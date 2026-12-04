import type { SupabaseClient } from "@supabase/supabase-js";

import { NEWS_BUCKET } from "@/lib/env";
import type { Region } from "@/lib/regions";

export type NewNewsRow = {
  region: Region;
  category: string | null;
  title: string;
  summary: string;
  image_url: string;
  image_path: string;
  link: string;
  news_date: string;
};

export type StoreErrorKind = "unique" | "daily_limit" | "other";

export class StoreError extends Error {
  constructor(
    public readonly kind: StoreErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "StoreError";
  }
}

/** Everything the send_realestate_news tool needs from storage. Faked in tests. */
export interface NewsStore {
  findByLink(region: Region, link: string): Promise<{ id: string; news_date: string } | null>;
  countForDate(region: Region, newsDate: string): Promise<number>;
  insert(row: NewNewsRow): Promise<{ id: string }>;
  uploadImage(path: string, bytes: Uint8Array, contentType: string): Promise<string>;
  deleteImage(path: string): Promise<void>;
}

export function createSupabaseNewsStore(client: SupabaseClient): NewsStore {
  return {
    async findByLink(region, link) {
      const { data, error } = await client
        .from("news")
        .select("id,news_date")
        .eq("region", region)
        .eq("link", link)
        .maybeSingle();
      if (error) throw new StoreError("other", `findByLink: ${error.message}`);
      return data ? { id: String(data.id), news_date: String(data.news_date) } : null;
    },

    async countForDate(region, newsDate) {
      const { count, error } = await client
        .from("news")
        .select("id", { count: "exact", head: true })
        .eq("region", region)
        .eq("news_date", newsDate);
      if (error) throw new StoreError("other", `countForDate: ${error.message}`);
      return count ?? 0;
    },

    async insert(row) {
      const { data, error } = await client.from("news").insert(row).select("id").single();
      if (error) {
        if (error.code === "23505") throw new StoreError("unique", error.message);
        if (error.code === "P0001" && error.message.includes("daily_limit_reached")) {
          throw new StoreError("daily_limit", error.message);
        }
        throw new StoreError("other", `insert: ${error.code ?? ""} ${error.message}`);
      }
      return { id: String(data.id) };
    },

    async uploadImage(path, bytes, contentType) {
      const { error } = await client.storage.from(NEWS_BUCKET).upload(path, bytes, {
        contentType,
        cacheControl: "31536000",
        upsert: false,
      });
      if (error) throw new StoreError("other", `uploadImage: ${error.message}`);
      return client.storage.from(NEWS_BUCKET).getPublicUrl(path).data.publicUrl;
    },

    async deleteImage(path) {
      const { error } = await client.storage.from(NEWS_BUCKET).remove([path]);
      if (error) throw new StoreError("other", `deleteImage: ${error.message}`);
    },
  };
}

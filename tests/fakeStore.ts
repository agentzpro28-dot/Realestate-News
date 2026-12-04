import { StoreError, type NewNewsRow, type NewsStore } from "@/lib/news/store";

export type FakeRow = NewNewsRow & { id: string };

/** In-memory NewsStore with the same constraints as the SQL schema. */
export class FakeStore implements NewsStore {
  rows: FakeRow[] = [];
  files = new Map<string, Uint8Array>();
  failNextInsert: StoreError | null = null;
  failUpload = false;
  private seq = 0;

  async findByLink(region: string, link: string) {
    const row = this.rows.find((r) => r.region === region && r.link === link);
    return row ? { id: row.id, news_date: row.news_date } : null;
  }

  async countForDate(region: string, newsDate: string) {
    return this.rows.filter((r) => r.region === region && r.news_date === newsDate).length;
  }

  async insert(row: NewNewsRow) {
    if (this.failNextInsert) {
      const error = this.failNextInsert;
      this.failNextInsert = null;
      throw error;
    }
    if (this.rows.some((r) => r.region === row.region && r.link === row.link)) {
      throw new StoreError("unique", "duplicate key value violates unique constraint");
    }
    if ((await this.countForDate(row.region, row.news_date)) >= 10) {
      throw new StoreError("daily_limit", "daily_limit_reached");
    }
    const id = `id-${++this.seq}`;
    this.rows.push({ ...row, id });
    return { id };
  }

  async uploadImage(path: string, bytes: Uint8Array) {
    if (this.failUpload) throw new StoreError("other", "storage down");
    if (this.files.has(path)) throw new StoreError("other", "exists");
    this.files.set(path, bytes);
    return `https://proj.supabase.co/storage/v1/object/public/news-images/${path}`;
  }

  async deleteImage(path: string) {
    this.files.delete(path);
  }
}

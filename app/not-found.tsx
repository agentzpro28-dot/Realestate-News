import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <p className="text-sm font-semibold tracking-[0.14em] text-violet-400 uppercase">404</p>
      <h1 className="mt-2 text-2xl font-bold text-white">Page not found</h1>
      <p className="mt-2 text-sm text-zinc-500">Pick a region to read today&apos;s real estate news.</p>
      <Link
        href="/tamilnadu"
        className="mt-6 inline-block rounded-full bg-violet-600 px-5 py-2 text-sm font-medium text-white hover:bg-violet-500"
      >
        Go to Tamil Nadu news
      </Link>
    </div>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[60vh] max-w-lg place-items-center px-4">
      <div className="panel p-6 text-center">
        <h1 className="text-xl font-bold text-navy">자료를 찾을 수 없습니다 / Not found</h1>
        <p className="mt-2 text-sm text-muted">요청한 화면이나 자료가 없거나 접근할 수 없습니다.</p>
        <Link className="btn mt-4" href="/">처음으로 / Home</Link>
      </div>
    </main>
  );
}

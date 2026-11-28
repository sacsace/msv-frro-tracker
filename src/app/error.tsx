"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-[60vh] max-w-lg place-items-center px-4">
      <div className="panel p-6 text-center">
        <h1 className="text-xl font-bold text-navy">화면을 불러오지 못했습니다 / This page could not be loaded.</h1>
        <button className="btn mt-4" type="button" onClick={() => reset()}>다시 시도 / Try again</button>
      </div>
    </main>
  );
}

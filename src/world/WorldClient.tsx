"use client";

import dynamic from "next/dynamic";

/** The world reads the address bar and the screen size on first render, so it only runs in the browser. */
export default dynamic(() => import("./World"), {
  ssr: false,
  loading: () => <div className="h-[72svh] max-h-[640px] w-full rounded-2xl border border-white/10 bg-black sm:aspect-video sm:h-auto sm:max-h-none" />,
});

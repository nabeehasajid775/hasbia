"use client";

import dynamic from "next/dynamic";

/**
 * The booth and the collection use the camera, canvas, IndexedDB and
 * localStorage, none of which exist on the server, so they render in the
 * browser only.
 */
const Loading = () => (
  <div className="grid min-h-[60vh] place-items-center">
    <span className="font-display animate-pulse text-2xl text-ink-faint">warming up the booth...</span>
  </div>
);

export const PhotoboothClient = dynamic(() => import("./Photobooth"), { ssr: false, loading: Loading });
export const CollectionClient = dynamic(() => import("./Collection"), { ssr: false, loading: Loading });
export const LiveBoothClient = dynamic(() => import("./live/LiveBooth"), { ssr: false, loading: Loading });
export const LiveLobbyClient = dynamic(() => import("./live/LiveLobby").then((m) => m.LiveLobby), { ssr: false });

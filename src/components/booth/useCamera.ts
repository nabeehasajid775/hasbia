"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraStatus = "idle" | "starting" | "live" | "denied" | "unavailable" | "insecure" | "error";

export interface CameraState {
  status: CameraStatus;
  error: string | null;
  devices: MediaDeviceInfo[];
  deviceId: string | null;
}

/**
 * Owns the getUserMedia stream. Attach `videoRef` to a <video>, call
 * `start()` from a user gesture, and the hook cleans up tracks on unmount.
 */
export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<CameraState>({ status: "idle", error: null, devices: [], deviceId: null });

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const start = useCallback(
    async (deviceId?: string) => {
      if (typeof window === "undefined") return;
      if (!window.isSecureContext) {
        setState((s) => ({ ...s, status: "insecure", error: "The camera only works on https:// or localhost." }));
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setState((s) => ({ ...s, status: "unavailable", error: "This browser has no camera access." }));
        return;
      }
      setState((s) => ({ ...s, status: "starting", error: null }));
      stop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
            : { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.muted = true;
          video.playsInline = true;
          await video.play().catch(() => undefined);
        }
        const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        const activeId = stream.getVideoTracks()[0]?.getSettings().deviceId ?? deviceId ?? null;
        setState({ status: "live", error: null, devices, deviceId: activeId });
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setState((s) => ({
            ...s,
            status: "denied",
            error: "Camera permission was blocked. Allow it from the camera icon in your address bar, then try again.",
          }));
        } else if (name === "NotFoundError" || name === "OverconstrainedError") {
          setState((s) => ({ ...s, status: "unavailable", error: "No camera was found on this device." }));
        } else if (name === "NotReadableError") {
          setState((s) => ({
            ...s,
            status: "error",
            error: "Your camera is busy in another app or tab. Close it there and try again.",
          }));
        } else {
          setState((s) => ({ ...s, status: "error", error: "The camera could not start. Try again?" }));
        }
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { videoRef, ...state, start, stop };
}

import { useEffect, useRef, useState, useCallback } from "react";
import { acquireLocalMedia, takePreparedMedia } from "../lib/localMedia";

export const useLocalMedia = ({ enabled, streamKey }) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [status, setStatus] = useState("idle"); // idle | requesting | ready | denied
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setStatus("idle");
      setError(null);
      return undefined;
    }

    let cancelled = false;

    const useStream = (mediaStream, message = null) => {
      if (cancelled) {
        mediaStream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = mediaStream;
      setStream(mediaStream);
      setCamOn(mediaStream.getVideoTracks().some((track) => track.enabled));
      setMicOn(mediaStream.getAudioTracks().some((track) => track.enabled));
      setError(message);
      setStatus("ready");
    };

    const start = async () => {
      setStatus("requesting");
      setError(null);

      try {
        const preparedStream = streamKey ? takePreparedMedia(streamKey) : null;
        if (preparedStream) {
          useStream(preparedStream.stream, preparedStream.warning);
          return;
        }
        const { stream: mediaStream, warning } = await acquireLocalMedia();
        useStream(mediaStream, warning);
      } catch (mediaError) {
        if (cancelled) return;
        setStatus("denied");
        setError(mediaError.message || "Couldn't access the camera or microphone.");
      }
    };

    start();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    };
  }, [enabled, streamKey, attempt]);

  // The self-view <video> is rendered only while the camera is on, so turning
  // the camera off and on mounts a NEW element: attach the stream every time.
  useEffect(() => {
    const el = videoRef.current;
    if (status === "ready" && camOn && el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      el.play?.().catch(() => {});
    }
  }, [status, camOn, stream]);

  // What the user asked for (a phone can stop the camera on its own when the
  // page goes to the background; we restore it when they come back).
  const wantCam = useRef(true);
  const wantMic = useRef(true);

  /** Get a fresh camera or mic track and swap it into the stream (the call picks it up). */
  const restartTrack = useCallback(async (kind) => {
    const current = streamRef.current;
    if (!current) return false;
    try {
      const fresh = await navigator.mediaDevices.getUserMedia(
        kind === "video"
          ? { video: true }
          : { audio: { channelCount: { ideal: 1 }, echoCancellation: true, noiseSuppression: false, autoGainControl: true } }
      );
      const track = kind === "video" ? fresh.getVideoTracks()[0] : fresh.getAudioTracks()[0];
      const others = current.getTracks().filter((t) => t.kind !== kind);
      current.getTracks().filter((t) => t.kind === kind).forEach((t) => t.stop());
      // New MediaStream object, so the self-view and the WebRTC sender both update.
      const next = new MediaStream([...others, track]);
      streamRef.current = next;
      setStream(next);
      if (kind === "video") setCamOn(true);
      else setMicOn(true);
      return true;
    } catch (err) {
      setError(err?.message || `Couldn't restart the ${kind === "video" ? "camera" : "microphone"}.`);
      return false;
    }
  }, []);

  const isDead = (track) => !track || track.readyState === "ended";

  const toggleCam = useCallback(async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!camOn || isDead(track)) {
      wantCam.current = true;
      if (isDead(track)) {
        await restartTrack("video");
      } else {
        track.enabled = true;
        setCamOn(true);
      }
    } else {
      wantCam.current = false;
      track.enabled = false;
      setCamOn(false);
    }
  }, [camOn, restartTrack]);

  const toggleMic = useCallback(async () => {
    const track = streamRef.current?.getAudioTracks()?.[0];
    if (!micOn || isDead(track)) {
      wantMic.current = true;
      if (isDead(track)) {
        await restartTrack("audio");
      } else {
        track.enabled = true;
        setMicOn(true);
      }
    } else {
      wantMic.current = false;
      track.enabled = false;
      setMicOn(false);
    }
  }, [micOn, restartTrack]);

  // The browser/phone stopped a track (app switch, screen lock, camera taken by
  // another app): show it as off, and bring it back when the page is visible again.
  useEffect(() => {
    if (!stream) return undefined;
    const onEnded = (e) => {
      if (e.target.kind === "video") setCamOn(false);
      else setMicOn(false);
    };
    const tracks = stream.getTracks();
    tracks.forEach((t) => t.addEventListener("ended", onEnded));

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const v = streamRef.current?.getVideoTracks()?.[0];
      const a = streamRef.current?.getAudioTracks()?.[0];
      if (wantCam.current && isDead(v)) restartTrack("video");
      if (wantMic.current && isDead(a)) restartTrack("audio");
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      tracks.forEach((t) => t.removeEventListener("ended", onEnded));
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [stream, restartTrack]);

  const retry = useCallback(() => setAttempt((previous) => previous + 1), []);

  return { videoRef, localStream: stream, camOn, micOn, status, error, toggleCam, toggleMic, retry };
};

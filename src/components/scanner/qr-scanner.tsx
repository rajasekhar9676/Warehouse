"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserQRCodeReader, type IScannerControls } from "@zxing/browser";
import {
  Camera,
  CameraOff,
  Flashlight,
  RefreshCw,
  Keyboard,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface QrScannerProps {
  onScan: (code: string) => void | Promise<void>;
  autoStart?: boolean;
  continuous?: boolean;
  className?: string;
  compact?: boolean;
}

interface TorchCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

export function QrScanner({
  onScan,
  autoStart = true,
  continuous = true,
  className,
  compact = false,
}: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: "", time: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [cameraActive, setCameraActive] = useState(autoStart);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop();
    } catch {
      // Ignore cleanup errors
    }
    controlsRef.current = null;

    const videoEl = videoRef.current;
    if (videoEl && videoEl.srcObject) {
      const stream = videoEl.srcObject as MediaStream;
      for (const track of stream.getTracks()) {
        track.stop();
      }
      videoEl.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(
    async (explicitDeviceId?: string) => {
      stopCamera();
      setPermissionError(null);

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setPermissionError(
          "Camera access is unavailable in this browser context. Use HTTPS or manual code entry below."
        );
        return;
      }

      const videoEl = videoRef.current;
      if (!videoEl) return;

      try {
        const reader = new BrowserQRCodeReader();
        const availableDevices = await BrowserQRCodeReader.listVideoInputDevices();
        setDevices(availableDevices);

        let deviceToUse = explicitDeviceId || selectedDeviceId;
        if (!deviceToUse && availableDevices.length > 0) {
          const rearCamera = availableDevices.find((d) =>
            /back|rear|environment/i.test(d.label)
          );
          deviceToUse = rearCamera?.deviceId || availableDevices[0]!.deviceId;
          setSelectedDeviceId(deviceToUse);
        }

        const handleDecode = (resultText: string) => {
          const now = Date.now();
          if (
            lastScanRef.current.code === resultText &&
            now - lastScanRef.current.time < 1800
          ) {
            return;
          }
          lastScanRef.current = { code: resultText, time: now };
          void onScanRef.current(resultText);

          if (!continuous) {
            setCameraActive(false);
          }
        };

        const controls = deviceToUse
          ? await reader.decodeFromVideoDevice(deviceToUse, videoEl, (result) => {
              if (result) handleDecode(result.getText());
            })
          : await reader.decodeFromConstraints(
              { video: { facingMode: { ideal: "environment" } } },
              videoEl,
              (result) => {
                if (result) handleDecode(result.getText());
              }
            );

        controlsRef.current = controls;

        // Detect torch support on active video track
        const stream = videoEl.srcObject as MediaStream | null;
        const track = stream?.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === "function") {
          const caps = track.getCapabilities() as TorchCapabilities;
          setTorchSupported(Boolean(caps.torch));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Camera permission denied";
        setPermissionError(
          `Unable to start camera (${msg}). Allow camera permission or use manual code entry.`
        );
        setCameraActive(false);
      }
    },
    [continuous, selectedDeviceId, stopCamera]
  );

  useEffect(() => {
    if (cameraActive) {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [cameraActive, startCamera, stopCamera]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.hidden) {
        stopCamera();
        setCameraActive(false);
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [stopCamera]);

  async function toggleTorch() {
    const videoEl = videoRef.current;
    const stream = videoEl?.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks()[0];
    if (!track) return;

    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as TorchConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  function switchCamera() {
    if (devices.length < 2) return;
    const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
    const nextDevice = devices[(idx + 1) % devices.length];
    if (nextDevice) {
      setSelectedDeviceId(nextDevice.deviceId);
      if (cameraActive) {
        void startCamera(nextDevice.deviceId);
      }
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    void onScan(trimmed);
    setManualCode("");
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <video
          ref={videoRef}
          playsInline
          muted
          className={cn(
            "w-full object-cover",
            compact ? "h-64 sm:h-72" : "h-[52vh] min-h-[280px] max-h-[460px]",
            !cameraActive && "hidden"
          )}
        />

        {!cameraActive && (
          <div
            className={cn(
              "flex flex-col items-center justify-center gap-3 px-6 text-center text-slate-300",
              compact ? "h-56" : "h-64"
            )}
          >
            <CameraOff className="h-10 w-10 text-slate-500" />
            <p className="text-sm font-medium">Camera scanner is paused</p>
            <Button size="lg" variant="success" onClick={() => setCameraActive(true)}>
              <Camera className="h-5 w-5" />
              Start Camera Scanner
            </Button>
          </div>
        )}

        {cameraActive && (
          <>
            {/* Targeting reticle */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-48 w-48 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)] sm:h-56 sm:w-56" />
            </div>

            {/* Overlay controls */}
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setCameraActive(false)}
                className="bg-slate-900/85 text-white hover:bg-slate-900"
              >
                <CameraOff className="h-4 w-4" />
                Stop
              </Button>

              <div className="flex items-center gap-2">
                {torchSupported && (
                  <Button
                    type="button"
                    size="sm"
                    variant={torchOn ? "success" : "secondary"}
                    onClick={toggleTorch}
                    className={!torchOn ? "bg-slate-900/85 text-white hover:bg-slate-900" : ""}
                  >
                    <Flashlight className="h-4 w-4" />
                    {torchOn ? "Light On" : "Light"}
                  </Button>
                )}

                {devices.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={switchCamera}
                    className="bg-slate-900/85 text-white hover:bg-slate-900"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Flip
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {permissionError && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>{permissionError}</span>
        </div>
      )}

      {/* Manual Code Entry Fallback */}
      <form onSubmit={handleManualSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Keyboard className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Enter Box ID (e.g. BOX-00001) or QR token manually"
            className="h-11 pl-9 text-sm"
          />
        </div>
        <Button type="submit" size="lg" className="h-11 px-5">
          Lookup
        </Button>
      </form>
    </div>
  );
}

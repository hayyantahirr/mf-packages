"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSelector } from "react-redux";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageSquareText,
  X,
  Send,
  Mic,
  Square,
  ImagePlus,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Leaf,
  Bot,
  AlertCircle,
  Loader2,
} from "lucide-react";

const STORAGE_KEY = "mf-packages-ai-chat-v1";
const STORAGE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_STORED_MESSAGES = 16;
const MAX_IMAGES_PER_MESSAGE = 3;
const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB before client compression
const MAX_UPLOAD_MEDIA_BYTES = 2.4 * 1024 * 1024; // Keep safely under server 2.5 MB cap
const MAX_USER_CHARS = 1500;

const ALLOWED_EXTERNAL_HOSTS = new Set([
  "mfpackages.com",
  "www.mfpackages.com",
  "wa.me",
  "www.facebook.com",
  "facebook.com",
  "www.instagram.com",
  "instagram.com",
  "www.google.com",
  "maps.google.com",
]);

const TOOL_STATUS_LABELS = {
  searchProducts: "Searching catalog...",
  getProductDetails: "Checking specifications...",
  calculateQuote: "Calculating bulk quote...",
  recommendSizeByCapacity: "Checking size guide...",
};

const QUICK_PROMPTS = [
  "Pouch size for 250g tea",
  "Custom pouch MOQ & printing",
  "Request free samples",
  "Shipping & payment info",
];

const INITIAL_MESSAGE = {
  id: "welcome-1",
  role: "assistant",
  text: "Hi! Welcome to MF Packages 👋 Ask me in English, Urdu, or Roman Urdu about pouch sizes, bulk pricing, custom printing, or upload a pouch photo / voice note to check availability.",
  timestamp: null,
};

function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getCurrentTimestamp() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(blob);
  });
}

function estimateDataUrlBytes(dataUrl) {
  const idx = dataUrl.indexOf(",");
  if (idx === -1) return Infinity;
  return Math.floor(((dataUrl.length - idx - 1) * 3) / 4);
}

/**
 * Downscale/compress large camera images on the client so mobile photos reliably fit
 * under the server's 2.5 MB attachment guardrail without losing visual clarity.
 */
async function prepareImageDataUrl(file) {
  const originalDataUrl = await blobToDataUrl(file);
  const originalMime = (file.type || "image/jpeg").toLowerCase();

  if (
    estimateDataUrlBytes(originalDataUrl) <= MAX_UPLOAD_MEDIA_BYTES &&
    ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(originalMime)
  ) {
    return { dataUrl: originalDataUrl, mediaType: originalMime };
  }

  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Unable to process image."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let compressed = canvas.toDataURL("image/jpeg", quality);
        while (estimateDataUrlBytes(compressed) > MAX_UPLOAD_MEDIA_BYTES && quality > 0.4) {
          quality -= 0.14;
          compressed = canvas.toDataURL("image/jpeg", quality);
        }

        if (estimateDataUrlBytes(compressed) > MAX_UPLOAD_MEDIA_BYTES) {
          reject(new Error("Image is too large even after compression. Please choose a smaller photo."));
          return;
        }

        resolve({ dataUrl: compressed, mediaType: "image/jpeg" });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error("Could not decode image file."));
    img.src = originalDataUrl;
  });
}

function loadStoredMessages() {
  if (typeof window === "undefined") return [INITIAL_MESSAGE];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [INITIAL_MESSAGE];
    const parsed = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      !Array.isArray(parsed.messages) ||
      Date.now() - Number(parsed.savedAt || 0) > STORAGE_TTL_MS
    ) {
      window.localStorage.removeItem(STORAGE_KEY);
      return [INITIAL_MESSAGE];
    }

    const clean = parsed.messages
      .filter(
        (m) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.text === "string" &&
          m.text.trim().length > 0,
      )
      .slice(-MAX_STORED_MESSAGES)
      .map((m, idx) => ({
        id: typeof m.id === "string" ? m.id : `restored-${idx}`,
        role: m.role,
        text: m.text,
        attachmentNote: typeof m.attachmentNote === "string" ? m.attachmentNote : null,
        timestamp: typeof m.timestamp === "string" ? m.timestamp : null,
      }));

    if (clean.length === 0) return [INITIAL_MESSAGE];
    return clean[0].id === INITIAL_MESSAGE.id ? clean : [INITIAL_MESSAGE, ...clean];
  } catch {
    return [INITIAL_MESSAGE];
  }
}

/**
 * Persist ONLY lightweight text messages and attachment notes (never base64 images/audio)
 * so localStorage never hits QuotaExceededError or stores dead blob URLs.
 */
function saveMessagesToStorage(messages) {
  if (typeof window === "undefined") return;
  try {
    const toStore = messages
      .filter((m) => m.id !== INITIAL_MESSAGE.id && (m.text?.trim() || m.attachmentNote))
      .slice(-MAX_STORED_MESSAGES)
      .map((m) => ({
        id: m.id,
        role: m.role,
        text: m.text || "",
        attachmentNote: m.attachmentNote || null,
        timestamp: m.timestamp || null,
      }));

    if (toStore.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        messages: toStore,
      }),
    );
  } catch {
    // Ignore storage quota / private-browsing failures silently
  }
}

function classifySafeHref(rawHref) {
  const href = String(rawHref || "").trim();
  if (!href || /^(javascript|data|vbscript):/i.test(href)) {
    return { kind: "unsafe", href: "" };
  }
  if (href.startsWith("/") && !href.startsWith("//")) {
    return { kind: "internal", href };
  }
  try {
    const parsed = new URL(href);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return { kind: "external", href: parsed.toString() };
    }
  } catch {
    // Invalid URL
  }
  return { kind: "unsafe", href: "" };
}

/**
 * Pure React inline Markdown renderer (links, **bold**, `code`) with zero dangerouslySetInnerHTML.
 * Enforces OWASP LLM05 safe link allowlisting on the client side too.
 */
function renderInlineMarkdown(line, keyPrefix, isUser) {
  const tokenRegex = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
  const nodes = [];
  let lastIndex = 0;
  let match;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    const key = `${keyPrefix}-${tokenIdx++}`;
    if (match[1] !== undefined && match[2] !== undefined) {
      const label = match[1];
      const safe = classifySafeHref(match[2]);
      const linkClass = isUser
        ? "underline font-semibold text-white hover:text-white/85"
        : "underline font-semibold text-brand-orange hover:text-brand-dark transition-colors";

      if (safe.kind === "internal") {
        nodes.push(
          <Link key={key} href={safe.href} className={linkClass}>
            {label}
          </Link>,
        );
      } else if (safe.kind === "external") {
        nodes.push(
          <a
            key={key}
            href={safe.href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(<span key={key}>{label}</span>);
      }
    } else if (match[3] !== undefined) {
      nodes.push(
        <strong key={key} className="font-bold">
          {match[3]}
        </strong>,
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={key}
          className={`px-1.5 py-0.5 rounded-md font-mono text-[12px] select-all ${
            isUser
              ? "bg-white/20 text-white"
              : "bg-brand-dark/8 text-brand-dark"
          }`}
        >
          {match[4]}
        </code>,
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

function FormattedMessageText({ text, isUser }) {
  const lines = String(text || "").split("\n");

  return (
    <div className="space-y-1.5 wrap-break-word">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1">
              <span
                className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                  isUser ? "bg-white/80" : "bg-brand-orange"
                }`}
              />
              <span className="flex-1">
                {renderInlineMarkdown(bulletMatch[1], `b-${idx}`, isUser)}
              </span>
            </div>
          );
        }

        return (
          <p key={idx} className="leading-relaxed">
            {renderInlineMarkdown(line, `p-${idx}`, isUser)}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Compact audio player rendered inside voice message bubbles and composer preview.
 */
function VoiceMessagePlayer({ src, duration, variant = "user" }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const handleTimeUpdate = () => {
      setCurrentTime(el.currentTime || 0);
      if (el.duration && isFinite(el.duration)) {
        setProgress((el.currentTime / el.duration) * 100);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setProgress(0);
      setCurrentTime(0);
    };

    el.addEventListener("timeupdate", handleTimeUpdate);
    el.addEventListener("ended", handleEnded);

    return () => {
      el.removeEventListener("timeupdate", handleTimeUpdate);
      el.removeEventListener("ended", handleEnded);
    };
  }, [src]);

  const togglePlayback = () => {
    const el = audioRef.current;
    if (!el || !src) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play().catch(() => setIsPlaying(false));
      setIsPlaying(true);
    }
  };

  const bars = [35, 65, 45, 85, 55, 95, 40, 75, 60, 90, 50, 70, 42, 80, 52, 68];
  const isUser = variant === "user";

  return (
    <div className="flex items-center gap-2.5 min-w-44">
      {src && <audio ref={audioRef} src={src} preload="metadata" />}
      <button
        type="button"
        onClick={togglePlayback}
        aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
        disabled={!src}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-60 ${
          isUser
            ? "bg-white text-brand-orange hover:bg-brand-section"
            : "bg-brand-orange text-white hover:bg-brand-orange/90"
        }`}
      >
        {isPlaying ? (
          <Pause className="w-3.5 h-3.5 fill-current" />
        ) : (
          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 flex flex-col gap-1">
        <div className="flex items-center gap-0.75 h-5">
          {bars.map((height, idx) => {
            const barPercent = ((idx + 1) / bars.length) * 100;
            const active = barPercent <= progress;
            return (
              <span
                key={idx}
                style={{ height: `${height}%` }}
                className={`flex-1 rounded-full transition-colors duration-150 ${
                  isUser
                    ? active
                      ? "bg-white"
                      : "bg-white/40"
                    : active
                      ? "bg-brand-orange"
                      : "bg-brand-dark/20"
                }`}
              />
            );
          })}
        </div>
        <div
          className={`flex justify-between text-[10px] font-medium tabular-nums ${
            isUser ? "text-white/85" : "text-brand-text/60"
          }`}
        >
          <span>{isPlaying ? formatTime(currentTime) : "Voice note"}</span>
          <span>{formatTime(duration || 0)}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Floating MF Packages AI Packaging Assistant connected to POST /api/chat (Gemini + CAG + Tools).
 */
const AIChatbot = () => {
  const selectedCurrency = useSelector(
    (state) => state.currency?.selectedCurrency || "PKR",
  );

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [hasHydratedStorage, setHasHydratedStorage] = useState(false);
  const [inputText, setInputText] = useState("");
  const [pendingImages, setPendingImages] = useState([]);
  const [pendingAudio, setPendingAudio] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTyping, setIsTyping] = useState(false);
  const [toolStatus, setToolStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [previewImage, setPreviewImage] = useState(null);

  const messagesRef = useRef(messages);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const recordingSecondsRef = useRef(0);
  const objectUrlsRef = useRef(new Set());
  const discardRecordingRef = useRef(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Restore lightweight text-only chat history from localStorage after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const restored = loadStoredMessages();
    if (restored.length > 1) {
      setMessages(restored);
    }
    setHasHydratedStorage(true);
  }, []);

  // Persist lightweight text turns whenever messages settle (not mid-stream)
  useEffect(() => {
    if (!hasHydratedStorage || isTyping) return;
    saveMessagesToStorage(messages);
  }, [messages, hasHydratedStorage, isTyping]);

  // Track object URLs so we can safely revoke them on unmount
  const createTrackedUrl = useCallback((blob) => {
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.add(url);
    return url;
  }, []);

  const stopRecordingStream = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      stopRecordingStream();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, [stopRecordingStream]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isTyping, toolStatus, isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (previewImage) {
        setPreviewImage(null);
      } else if (isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, previewImage]);

  // Clear inline error banner after 6s
  useEffect(() => {
    if (!errorMsg) return;
    const t = setTimeout(() => setErrorMsg(""), 6000);
    return () => clearTimeout(t);
  }, [errorMsg]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 104)}px`;
  }, [inputText]);

  const handleImageSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const maxAllowed = MAX_IMAGES_PER_MESSAGE - pendingImages.length;
    if (maxAllowed <= 0) {
      setErrorMsg(`You can attach up to ${MAX_IMAGES_PER_MESSAGE} images per message.`);
      return;
    }

    const accepted = [];
    for (const file of files.slice(0, maxAllowed)) {
      if (!file.type.startsWith("image/")) {
        setErrorMsg("Please select valid image files only.");
        continue;
      }
      if (file.size > MAX_RAW_IMAGE_BYTES) {
        setErrorMsg("Each image must be smaller than 10 MB.");
        continue;
      }

      try {
        const { dataUrl, mediaType } = await prepareImageDataUrl(file);
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          url: createTrackedUrl(file),
          dataUrl,
          mediaType,
        });
      } catch (err) {
        setErrorMsg(err?.message || "Could not process selected image.");
      }
    }

    if (accepted.length > 0) {
      setPendingImages((prev) => [...prev, ...accepted]);
    }
  };

  const removePendingImage = (id) => {
    setPendingImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
        objectUrlsRef.current.delete(target.url);
      }
      return prev.filter((img) => img.id !== id);
    });
  };

  const clearPendingAudio = () => {
    if (pendingAudio?.url) {
      URL.revokeObjectURL(pendingAudio.url);
      objectUrlsRef.current.delete(pendingAudio.url);
    }
    setPendingAudio(null);
  };

  const startRecording = async () => {
    setErrorMsg("");
    clearPendingAudio();

    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorMsg("Voice recording isn't supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      discardRecordingRef.current = false;
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopRecordingStream();
        if (discardRecordingRef.current) {
          audioChunksRef.current = [];
          return;
        }
        const mimeType = (recorder.mimeType || "audio/webm").split(";")[0].trim();
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];

        if (blob.size > 0) {
          if (blob.size > MAX_UPLOAD_MEDIA_BYTES) {
            setErrorMsg("Voice note is too long (max 2.4 MB). Please record a shorter clip.");
            return;
          }
          try {
            const dataUrl = await blobToDataUrl(blob);
            const url = createTrackedUrl(blob);
            setPendingAudio({
              url,
              dataUrl,
              mediaType: mimeType,
              duration: Math.max(1, recordingSecondsRef.current),
            });
          } catch {
            setErrorMsg("Could not process voice recording.");
          }
        }
      };

      recorder.start();
      setIsRecording(true);

      recordTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        setRecordingSeconds(recordingSecondsRef.current);
      }, 1000);
    } catch {
      stopRecordingStream();
      setIsRecording(false);
      setErrorMsg("Microphone access was denied. Please allow mic permission.");
    }
  };

  const stopRecording = () => {
    discardRecordingRef.current = false;
    setIsRecording(false);
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      stopRecordingStream();
    }
  };

  const cancelRecording = () => {
    discardRecordingRef.current = true;
    setIsRecording(false);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      stopRecordingStream();
    }
  };

  const sendMessage = useCallback(
    async (overrideText) => {
      if (isTyping) return;

      const text = (typeof overrideText === "string" ? overrideText : inputText).trim();
      const imagesToSend = typeof overrideText === "string" ? [] : pendingImages;
      const audioToSend = typeof overrideText === "string" ? null : pendingAudio;

      if (!text && imagesToSend.length === 0 && !audioToSend) return;

      if (text.length > MAX_USER_CHARS) {
        setErrorMsg(`Please keep messages under ${MAX_USER_CHARS} characters.`);
        return;
      }

      setErrorMsg("");

      const attachmentNotes = [];
      if (imagesToSend.length > 0) {
        attachmentNotes.push(
          imagesToSend.length === 1
            ? "[Shared 1 pouch photo]"
            : `[Shared ${imagesToSend.length} pouch photos]`,
        );
      }
      if (audioToSend) {
        attachmentNotes.push(`[Sent voice note (${formatTime(audioToSend.duration)})]`);
      }

      const userMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        text,
        images: imagesToSend,
        audio: audioToSend,
        attachmentNote: attachmentNotes.length > 0 ? attachmentNotes.join(" ") : null,
        timestamp: getCurrentTimestamp(),
      };

      const botMessageId = `bot-${Date.now() + 1}`;

      // Build lightweight prior history (text + attachment labels only, never old heavy base64 blobs)
      const priorHistory = messagesRef.current
        .filter((m) => m.id !== INITIAL_MESSAGE.id)
        .slice(-(MAX_STORED_MESSAGES - 1))
        .map((m) => {
          const combinedText = [m.text, m.attachmentNote].filter(Boolean).join("\n").trim();
          return combinedText
            ? {
                id: m.id,
                role: m.role,
                parts: [{ type: "text", text: combinedText }],
              }
            : null;
        })
        .filter(Boolean);

      // Build current multimodal user turn with real base64 data URLs for Gemini
      const currentParts = [];
      if (text) {
        currentParts.push({ type: "text", text });
      }
      for (const img of imagesToSend) {
        currentParts.push({
          type: "file",
          mediaType: img.mediaType,
          url: img.dataUrl,
        });
      }
      if (audioToSend) {
        currentParts.push({
          type: "file",
          mediaType: audioToSend.mediaType,
          url: audioToSend.dataUrl,
        });
      }

      const apiMessages = [
        ...priorHistory,
        {
          id: userMessage.id,
          role: "user",
          parts: currentParts,
        },
      ];

      setMessages((prev) => [...prev, userMessage]);
      if (typeof overrideText !== "string") {
        setInputText("");
        setPendingImages([]);
        setPendingAudio(null);
      }

      setIsTyping(true);
      setToolStatus("");

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      let assistantCreated = false;
      let accumulatedText = "";

      const upsertAssistantText = (nextText) => {
        if (!assistantCreated) {
          assistantCreated = true;
          setMessages((prev) => [
            ...prev,
            {
              id: botMessageId,
              role: "assistant",
              text: nextText,
              timestamp: getCurrentTimestamp(),
            },
          ]);
        } else {
          setMessages((prev) =>
            prev.map((m) => (m.id === botMessageId ? { ...m, text: nextText } : m)),
          );
        }
      };

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: apiMessages,
            currency: selectedCurrency,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errText = "Could not reach the AI assistant right now. Please try again.";
          try {
            const errJson = await response.json();
            if (errJson?.error) errText = errJson.error;
          } catch {
            // Keep fallback error text
          }
          setErrorMsg(errText);
          return;
        }

        const reader = response.body?.getReader();
        if (!reader) {
          setErrorMsg("Streaming response was unavailable. Please try again.");
          return;
        }

        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split(/\r?\n\r?\n/);
          buffer = events.pop() || "";

          for (const rawEvent of events) {
            const dataLines = rawEvent
              .split(/\r?\n/)
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trim());

            for (const payload of dataLines) {
              if (!payload || payload === "[DONE]") continue;

              let chunk;
              try {
                chunk = JSON.parse(payload);
              } catch {
                continue;
              }

              if (chunk.type === "text-delta" && typeof chunk.delta === "string") {
                setToolStatus("");
                accumulatedText += chunk.delta;
                upsertAssistantText(accumulatedText);
              } else if (chunk.type === "tool-input-start" && chunk.toolName) {
                setToolStatus(
                  TOOL_STATUS_LABELS[chunk.toolName] || "Checking live catalog...",
                );
              } else if (chunk.type === "error") {
                setErrorMsg(
                  chunk.errorText ||
                    "Something went wrong while generating a reply. Please try again.",
                );
              }
            }
          }
        }

        if (!accumulatedText.trim() && !assistantCreated) {
          setErrorMsg(
            "I didn't receive a reply. Please try again or reach us on WhatsApp (+92 332 2464729).",
          );
        }
      } catch (err) {
        if (err?.name !== "AbortError") {
          setErrorMsg("Connection interrupted. Please check your internet and try again.");
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setToolStatus("");
        setIsTyping(false);
      }
    },
    [inputText, pendingImages, pendingAudio, selectedCurrency, isTyping],
  );

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleResetChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (isRecording) {
      cancelRecording();
    }
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
    setPendingImages([]);
    setPendingAudio(null);
    setInputText("");
    setIsTyping(false);
    setToolStatus("");
    setErrorMsg("");
    setPreviewImage(null);
    setMessages([INITIAL_MESSAGE]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const canSend =
    !isTyping &&
    (Boolean(inputText.trim()) ||
      pendingImages.length > 0 ||
      Boolean(pendingAudio));

  return (
    <>
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-55 flex flex-col items-end pointer-events-none">
        {/* Chat Box Popup */}
        <AnimatePresence>
          {isOpen && (
            <motion.section
              role="dialog"
              aria-label="MF Packages AI Chatbot"
              initial={{ opacity: 0, y: 20, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 360, damping: 28 }}
              className="pointer-events-auto mb-3 w-[calc(100vw-2rem)] sm:w-[460px] md:w-[480px] h-[min(460px,calc(100dvh-10.5rem))] bg-brand-header rounded-3xl shadow-[0_24px_70px_-16px_rgba(40,30,42,0.45)] border border-brand-dark/10 flex flex-col overflow-hidden origin-bottom-right"
            >
              {/* Header */}
              <header className="relative bg-brand-dark text-white px-5 py-3.5 flex items-center justify-between gap-3 overflow-hidden shrink-0">
                {/* Subtle brand glows */}
                <div className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-brand-orange/25 blur-2xl" />
                <div className="pointer-events-none absolute -bottom-10 -left-8 w-28 h-28 rounded-full bg-brand-success/20 blur-2xl" />

                <div className="relative flex items-center gap-3">
                  <div className="relative w-10 h-10 rounded-2xl bg-linear-to-br from-brand-orange to-[#ff6b52] flex items-center justify-center shadow-lg shadow-brand-orange/30 shrink-0">
                    <Sparkles className="w-5 h-5 text-white" />
                    <span
                      className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-brand-success border-2 border-brand-dark"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-sm font-bold tracking-tight text-white">
                        MF AI Assistant
                      </h2>
                      <Leaf className="w-3.5 h-3.5 text-brand-success" />
                    </div>
                    <p className="text-[11px] text-white/70 flex items-center gap-1.5">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-brand-success" />
                      Online • Quotes in {selectedCurrency}
                    </p>
                  </div>
                </div>

                <div className="relative flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleResetChat}
                    title="Reset conversation"
                    aria-label="Reset conversation"
                    className="p-2 rounded-xl bg-white/8 text-white/85 hover:text-white hover:bg-white/18 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Close chat"
                    aria-label="Close chat"
                    className="p-2 rounded-xl bg-white/10 text-white hover:bg-brand-orange transition-colors cursor-pointer"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>
                </div>
              </header>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto bg-brand-section px-4 py-4 space-y-4 no-scrollbar">
                {/* Capability Pill */}
                <div className="flex justify-center">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-brand-dark/55 bg-white/80 border border-brand-dark/5 px-3 py-1 rounded-full">
                    <Sparkles className="w-3 h-3 text-brand-orange" />
                    English · Urdu · Photos · Voice
                  </span>
                </div>

                {messages.map((msg) => {
                  const isUser = msg.role === "user";
                  const showRestoredAttachmentNote =
                    Boolean(msg.attachmentNote) &&
                    !msg.images?.length &&
                    !msg.audio;

                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      className={`flex items-end gap-2 ${
                        isUser ? "justify-end" : "justify-start"
                      }`}
                    >
                      {!isUser && (
                        <div className="w-7 h-7 rounded-xl bg-brand-dark text-white flex items-center justify-center shrink-0 mb-0.5 shadow-sm">
                          <Bot className="w-4 h-4 text-brand-orange" />
                        </div>
                      )}

                      <div
                        className={`flex flex-col max-w-[82%] ${
                          isUser ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs space-y-2 ${
                            isUser
                              ? "bg-brand-orange text-white rounded-br-sm"
                              : "bg-brand-header text-brand-text border border-brand-dark/6 rounded-bl-sm"
                          }`}
                        >
                          {/* Attached Images (live session) */}
                          {msg.images?.length > 0 && (
                            <div
                              className={`grid gap-1.5 ${
                                msg.images.length === 1
                                  ? "grid-cols-1"
                                  : "grid-cols-2"
                              }`}
                            >
                              {msg.images.map((img) => (
                                <button
                                  key={img.id}
                                  type="button"
                                  onClick={() => setPreviewImage(img.url)}
                                  className="relative overflow-hidden rounded-xl border border-white/25 block cursor-zoom-in group"
                                >
                                  <Image
                                    src={img.url}
                                    alt={img.name || "Uploaded image"}
                                    width={220}
                                    height={160}
                                    unoptimized
                                    className="w-full h-28 object-cover transition-transform duration-300 group-hover:scale-105"
                                  />
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Voice Note (live session) */}
                          {msg.audio && (
                            <VoiceMessagePlayer
                              src={msg.audio.url}
                              duration={msg.audio.duration}
                              variant={isUser ? "user" : "assistant"}
                            />
                          )}

                          {/* Lightweight Attachment Note (restored from localStorage) */}
                          {showRestoredAttachmentNote && (
                            <p className="text-[11px] italic opacity-80">
                              {msg.attachmentNote}
                            </p>
                          )}

                          {/* Text */}
                          {msg.text && (
                            <FormattedMessageText text={msg.text} isUser={isUser} />
                          )}
                        </div>

                        {msg.timestamp && (
                          <span className="text-[10px] text-brand-text/45 mt-1 px-1">
                            {msg.timestamp}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })}

                {/* Quick Starter Prompts (shown only when starting fresh) */}
                {messages.length === 1 && !isTyping && (
                  <div className="pt-1 flex flex-wrap gap-2 pl-9">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendMessage(prompt)}
                        className="text-[11px] font-semibold text-brand-dark bg-brand-header border border-brand-orange/25 hover:border-brand-orange hover:bg-brand-orange/5 hover:text-brand-orange px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}

                {/* Typing / Tool Execution Indicator */}
                {isTyping && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-end gap-2"
                  >
                    <div className="w-7 h-7 rounded-xl bg-brand-dark text-white flex items-center justify-center shrink-0">
                      <Bot className="w-4 h-4 text-brand-orange" />
                    </div>
                    <div className="bg-brand-header border border-brand-dark/6 rounded-2xl rounded-bl-sm px-4 py-2.5 shadow-xs flex items-center gap-2">
                      {toolStatus ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 text-brand-orange animate-spin" />
                          <span className="text-[11px] font-medium text-brand-dark/75">
                            {toolStatus}
                          </span>
                        </>
                      ) : (
                        [0, 1, 2].map((dot) => (
                          <motion.span
                            key={dot}
                            className="w-1.5 h-1.5 rounded-full bg-brand-orange"
                            animate={{ y: [0, -4, 0], opacity: [0.5, 1, 0.5] }}
                            transition={{
                              duration: 0.8,
                              repeat: Infinity,
                              delay: dot * 0.16,
                            }}
                          />
                        ))
                      )}
                    </div>
                  </motion.div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Composer Footer */}
              <footer className="bg-brand-header border-t border-brand-dark/8 px-3 pt-2.5 pb-3 space-y-2 shrink-0">
                {/* Inline Error Notice */}
                <AnimatePresence>
                  {errorMsg && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      className="flex items-center gap-2 text-[11px] font-medium text-brand-orange bg-brand-orange/8 border border-brand-orange/20 rounded-xl px-3 py-1.5"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Pending Image Previews */}
                {pendingImages.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {pendingImages.map((img) => (
                      <div
                        key={img.id}
                        className="relative w-14 h-14 rounded-xl overflow-hidden border border-brand-dark/10 shrink-0 group"
                      >
                        <Image
                          src={img.url}
                          alt={img.name}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removePendingImage(img.id)}
                          aria-label={`Remove ${img.name}`}
                          className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-brand-dark/85 text-white flex items-center justify-center hover:bg-brand-orange transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pending Recorded Audio Preview */}
                {pendingAudio && !isRecording && (
                  <div className="flex items-center gap-2 bg-brand-section border border-brand-dark/8 rounded-2xl px-3 py-2">
                    <div className="flex-1">
                      <VoiceMessagePlayer
                        src={pendingAudio.url}
                        duration={pendingAudio.duration}
                        variant="assistant"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={clearPendingAudio}
                      aria-label="Discard voice note"
                      className="p-1.5 rounded-lg text-brand-text/50 hover:text-brand-orange hover:bg-brand-orange/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Active Recording Bar OR Standard Input Bar */}
                {isRecording ? (
                  <div className="flex items-center gap-2.5 bg-brand-orange/8 border border-brand-orange/30 rounded-2xl px-3 py-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-orange animate-pulse shrink-0" />
                    <span className="text-xs font-bold text-brand-dark tabular-nums">
                      {formatTime(recordingSeconds)}
                    </span>

                    {/* Animated Waveform */}
                    <div className="flex-1 flex items-center justify-center gap-1 h-5">
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
                        <motion.span
                          key={i}
                          className="w-1 rounded-full bg-brand-orange"
                          animate={{ height: ["25%", "95%", "35%"] }}
                          transition={{
                            duration: 0.65 + (i % 3) * 0.15,
                            repeat: Infinity,
                            repeatType: "mirror",
                            delay: i * 0.06,
                          }}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={cancelRecording}
                      title="Cancel recording"
                      aria-label="Cancel recording"
                      className="p-2 rounded-xl text-brand-text/60 hover:text-brand-orange hover:bg-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={stopRecording}
                      title="Stop recording"
                      aria-label="Stop recording"
                      className="w-9 h-9 rounded-xl bg-brand-orange text-white flex items-center justify-center hover:bg-brand-orange/90 shadow-md shadow-brand-orange/25 transition-transform active:scale-95 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-end gap-1.5 bg-brand-section border border-brand-dark/8 focus-within:border-brand-orange/50 focus-within:ring-2 focus-within:ring-brand-orange/15 rounded-2xl p-1.5 transition-all">
                    {/* Hidden Image Upload Input */}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleImageSelect}
                      className="hidden"
                    />

                    {/* Upload Image Button */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isTyping}
                      title="Upload pouch photo"
                      aria-label="Upload pouch photo"
                      className="w-9 h-9 rounded-xl text-brand-dark/65 hover:text-brand-orange hover:bg-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <ImagePlus className="w-4.5 h-4.5" />
                    </button>

                    {/* Text Input */}
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={handleKeyDown}
                      maxLength={MAX_USER_CHARS}
                      placeholder="Ask about pouches, sizes, prices..."
                      className="flex-1 bg-transparent resize-none border-none outline-none text-[13px] text-brand-text placeholder:text-brand-text/45 py-2 px-1 max-h-26 leading-snug no-scrollbar"
                    />

                    {/* Record Voice Button */}
                    <button
                      type="button"
                      onClick={startRecording}
                      disabled={isTyping}
                      title="Record voice note"
                      aria-label="Record voice note"
                      className="w-9 h-9 rounded-xl text-brand-dark/65 hover:text-brand-orange hover:bg-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <Mic className="w-4.5 h-4.5" />
                    </button>

                    {/* Send Button */}
                    <button
                      type="button"
                      onClick={() => sendMessage()}
                      disabled={!canSend}
                      title="Send message"
                      aria-label="Send message"
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                        canSend
                          ? "bg-brand-orange text-white hover:bg-brand-orange/90 shadow-md shadow-brand-orange/30 active:scale-95"
                          : "bg-brand-dark/10 text-brand-dark/30 cursor-not-allowed"
                      }`}
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <p className="text-[10px] text-center text-brand-text/40">
                  Powered by <span className="font-semibold text-brand-dark/60">MF Packages AI</span> • Live catalog &amp; tiered pricing
                </p>
              </footer>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Floating Toggle Button */}
        <div className="pointer-events-auto relative group flex items-center gap-3">
          {/* Hover Tooltip Pill */}
          {!isOpen && (
            <span className="hidden sm:inline-flex items-center gap-1.5 bg-brand-dark text-white text-xs font-semibold px-3.5 py-2 rounded-full shadow-xl border border-white/10 opacity-0 translate-x-2 pointer-events-none group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 whitespace-nowrap">
              <Sparkles className="w-3.5 h-3.5 text-brand-orange" />
              Ask MF AI
            </span>
          )}

          <motion.button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            aria-label={isOpen ? "Close AI Chatbot" : "Open AI Chatbot"}
            aria-expanded={isOpen}
            className={`relative w-14 h-14 sm:w-15 sm:h-15 rounded-full flex items-center justify-center shadow-[0_14px_35px_-6px_rgba(40,30,42,0.5)] border-2 transition-colors duration-300 cursor-pointer ${
              isOpen
                ? "bg-brand-orange border-white/25 text-white"
                : "bg-brand-dark border-brand-orange/60 text-white hover:border-brand-orange"
            }`}
          >
            {/* Ambient Pulse Ring when closed */}
            {!isOpen && (
              <span
                className="absolute inset-0 rounded-full bg-brand-orange/30 animate-ping pointer-events-none"
                style={{ animationDuration: "2.6s" }}
                aria-hidden="true"
              />
            )}

            {/* Online Eco Dot */}
            {!isOpen && (
              <span
                className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-brand-success border-2 border-white shadow-sm"
                aria-hidden="true"
              />
            )}

            <AnimatePresence mode="wait" initial={false}>
              {isOpen ? (
                <motion.span
                  key="close"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                >
                  <X className="w-6 h-6" />
                </motion.span>
              ) : (
                <motion.span
                  key="open"
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.7, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="relative flex items-center justify-center"
                >
                  <MessageSquareText className="w-6 h-6 text-white" />
                  <Sparkles className="w-3 h-3 text-brand-orange absolute -top-2 -right-2" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>

      {/* Full-size Image Preview Modal */}
      <AnimatePresence>
        {previewImage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-70 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              aria-label="Close image preview"
              className="absolute top-5 right-5 p-2.5 rounded-full bg-white/10 text-white hover:bg-brand-orange transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-2xl max-h-[80vh] rounded-2xl overflow-hidden shadow-2xl"
            >
              <Image
                src={previewImage}
                alt="Uploaded attachment preview"
                width={900}
                height={700}
                unoptimized
                className="max-h-[80vh] w-auto object-contain rounded-2xl"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default AIChatbot;

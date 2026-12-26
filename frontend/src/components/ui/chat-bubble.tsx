import * as React from "react";
import { Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Modal } from "./modal";
import { CopyButton } from "@/components/dashboard/CopyButton";
import { matrixService } from "@/services/matrixService";
import { detectSafeImageMime, fileTypeLabel, inferSafeFileMime, mediaBytesMatchMime, safeHttpUrl, safeMediaMime } from "@/services/matrixPayload.mjs";

interface ChatBubbleProps {
  senderName: string;
  content: string;
  timestamp: number;
  isMe: boolean;
  /** First message of a consecutive run from one sender. */
  startsGroup: boolean;
  showSender: boolean;
  type?: "text" | "image" | "file";
  fileName?: string;
  fileUrl?: string;
  mediaSource?: string;
  mimeType?: string;
}

export function ChatBubble({ senderName, content, timestamp, isMe, startsGroup, showSender, type = "text", fileName, fileUrl, mediaSource, mimeType }: ChatBubbleProps) {
  const [downloadedMedia, setDownloadedMedia] = React.useState<{ source: string; url: string; mime: string } | null>(null);
  const safeFileUrl = safeHttpUrl(fileUrl);
  const downloaded = downloadedMedia?.source === mediaSource ? downloadedMedia : null;
  const resolvedUrl = safeFileUrl || downloaded?.url;
  const [mediaState, setMediaState] = React.useState<{ source: string; error?: string } | null>(null);
  const [mediaAttempt, setMediaAttempt] = React.useState(0);
  const [preview, setPreview] = React.useState(false);
  const loadingMedia = Boolean(mediaSource && !safeFileUrl && mediaState?.source !== mediaSource);
  const mediaError = mediaState?.source === mediaSource ? mediaState?.error || "" : "";

  React.useEffect(() => {
    if (safeFileUrl || !mediaSource) return;
    let isMounted = true;
    let objectUrl: string | undefined;
    matrixService.getMedia(mediaSource).then((bytes) => {
      if (!isMounted) return;
      try {
        const supportedMime = type === "image"
          ? (safeMediaMime("image", mimeType) || detectSafeImageMime(bytes))
          : (safeMediaMime("file", mimeType) || inferSafeFileMime(fileName || "", mimeType));
        if (!supportedMime || !mediaBytesMatchMime(bytes, supportedMime)) {
          throw new Error("Matrix media content did not match a supported file type.");
        }
        const blob = new Blob([bytes.slice().buffer], { type: supportedMime });
        objectUrl = URL.createObjectURL(blob);
        setDownloadedMedia({ source: mediaSource, url: objectUrl, mime: supportedMime });
        setMediaState({ source: mediaSource });
      } catch {
        setMediaState({ source: mediaSource, error: "This file could not be displayed." });
      }
    }).catch((error: unknown) => {
      if (isMounted) {
        setMediaState({ source: mediaSource, error: error instanceof Error ? error.message : "This file could not be loaded." });
      }
    });
    return () => {
      isMounted = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [safeFileUrl, mediaSource, mimeType, type, fileName, mediaAttempt]);

  const retry = () => {
    setMediaState(null);
    setMediaAttempt((attempt) => attempt + 1);
  };

  const date = new Date(timestamp);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  // Only types the browser renders inertly are offered for opening in a tab.
  const openable = downloaded && (downloaded.mime === "application/pdf" || downloaded.mime === "text/plain");
  const caption = type === "image" && content && content !== fileName ? content : "";

  return (
    <article
      aria-label={`${isMe ? "You" : senderName}, ${time}`}
      className={cn("group flex flex-col", isMe ? "items-end" : "items-start", startsGroup ? "mt-4" : "mt-1")}
    >
      {startsGroup && (
        <p className="mb-1 px-1 text-xs text-muted-foreground">
          {showSender && !isMe && <span className="mr-2 font-semibold text-foreground">{senderName}</span>}
          <time dateTime={date.toISOString()} title={date.toLocaleString()}>{time}</time>
        </p>
      )}
      <div className={cn("flex max-w-[88%] items-center gap-1 sm:max-w-[75%] xl:max-w-[36rem]", isMe && "flex-row-reverse")}>
        <div
          title={date.toLocaleString()}
          className={cn(
            "min-w-0 rounded-[1.25rem] text-[15px] leading-relaxed",
            type === "image" ? "p-1.5" : "px-4 py-2.5",
            isMe ? "rounded-br-md bg-foreground text-background" : "rounded-bl-md bg-raised",
          )}
        >
          {type === "text" && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{content}</p>}

          {type === "image" && (
            <figure>
              <div className="flex min-h-40 w-[22rem] max-w-full items-center justify-center overflow-hidden rounded-2xl bg-muted">
                {mediaError ? (
                  <div role="alert" className="p-4 text-center text-sm">
                    <p>{mediaError}</p>
                    <button type="button" onClick={retry} className="mt-2 font-semibold underline underline-offset-4">Retry</button>
                  </div>
                ) : loadingMedia ? (
                  <Loader2 className="size-5 animate-spin" aria-label="Loading image" />
                ) : resolvedUrl ? (
                  <button type="button" onClick={() => setPreview(true)} className="w-full" aria-label={`Preview ${fileName || "image"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={resolvedUrl} alt={fileName || "Shared image"} className="max-h-80 w-full object-contain" />
                  </button>
                ) : (
                  <p className="p-4 text-sm">Image unavailable</p>
                )}
              </div>
              {caption && <figcaption className="px-2.5 py-1.5">{caption}</figcaption>}
            </figure>
          )}

          {type === "file" && (
            <div className="flex w-[20rem] max-w-full items-center gap-3">
              <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", isMe ? "bg-background/15" : "bg-muted")}>
                {loadingMedia ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <FileText className="size-5" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold" title={fileName}>{fileName || "Attachment"}</span>
                <span className="block text-xs opacity-70">{mediaError || (loadingMedia ? "Loading…" : fileTypeLabel(mimeType, fileName))}</span>
                {mediaError && <button type="button" onClick={retry} className="text-xs font-semibold underline underline-offset-4">Retry</button>}
              </span>
              {openable && (
                <a href={resolvedUrl} target="_blank" rel="noopener noreferrer" className="p-2" aria-label={`Open ${fileName}`} title="Open">
                  <ExternalLink className="size-4" />
                </a>
              )}
              {resolvedUrl && (
                <a href={resolvedUrl} download={fileName || "attachment"} className="p-2" aria-label={`Download ${fileName || "attachment"}`} title="Download">
                  <Download className="size-4" />
                </a>
              )}
            </div>
          )}
        </div>
        <CopyButton
          value={type === "text" ? content : fileName || ""}
          label={type === "text" ? "Copy message" : "Copy file name"}
          className="opacity-0 focus-visible:opacity-100 group-hover:opacity-100 max-sm:hidden"
        />
      </div>

      {preview && resolvedUrl && (
        <Modal isOpen onClose={() => setPreview(false)} title={fileName || "Image"} className="w-[min(60rem,calc(100vw-1.5rem))]!">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={resolvedUrl} alt={fileName || "Shared image"} className="mx-auto max-h-[65dvh] object-contain" />
          <a href={resolvedUrl} download={fileName || "image"} className="pill pill-line mt-4">
            <Download className="size-4" aria-hidden="true" /> Download
          </a>
        </Modal>
      )}
    </article>
  );
}
export default ChatBubble;

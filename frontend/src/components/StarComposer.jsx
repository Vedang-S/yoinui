import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import {
  clearTodayEntry,
  loadDraft,
  saveDraft,
  saveTextDraftSync,
  saveTodayEntry,
} from '../db/database.js';
import {
  publishSharedStar,
  unshareSharedStar,
} from '../lib/friendsClient.js';
import {
  formatDateKeyParts,
  getLocalTimeString,
} from '../lib/keepsakeDate.js';
import { getMonthEndUnsealDateKey } from '../lib/keepsakeDrawer.js';
import { createCanvasPhotoLayout } from '../lib/mediaLayout.js';
import {
  createMediaId,
  formatDuration,
  getNowMs,
  getSupportedAudioMimeType,
  prepareMediaAttachment,
} from '../lib/mediaUtils.js';
import { getStarSeed } from '../lib/starField.js';
import { nightHushController } from '../lib/nightHushAudio.js';
import { uiSounds } from '../lib/uiSounds.js';
import { useTheme } from '../themes/useTheme.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { MediaAttachment } from './MediaAttachment.jsx';
import { RoughPatch } from './RoughPatch.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { ScrapbookCanvasView } from './ScrapbookCanvasView.jsx';
import { ScrapbookDrawPad } from './ScrapbookDrawPad.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './StarComposer.css';

function SketchIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3M9 21h6" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function ThreadKnotSwatch({ color, isSelected, seed, ringColor }) {
  const { knotPaths, ringPaths } = useMemo(() => {
    const generator = rough.generator();
    const knot = generator.circle(15, 15, 13, {
      seed,
      roughness: 1.5,
      stroke: color,
      strokeWidth: 1.4,
      fill: color,
      fillStyle: 'hachure',
      hachureGap: 3,
      fillWeight: 1.4,
      disableMultiStroke: true,
    });
    const ring = isSelected
      ? generator.circle(15, 15, 22, {
          seed: seed + 11,
          roughness: 1.4,
          stroke: ringColor,
          strokeWidth: 1.3,
          disableMultiStroke: true,
        })
      : null;

    return {
      knotPaths: generator.toPaths(knot),
      ringPaths: ring ? generator.toPaths(ring) : [],
    };
  }, [color, isSelected, ringColor, seed]);

  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 30 30"
      aria-hidden="true"
      focusable="false"
    >
      {knotPaths.map((info, i) => (
        <path
          key={`k-${i}`}
          d={info.d}
          stroke={info.stroke || color}
          strokeWidth={info.strokeWidth || 1.4}
          strokeLinecap="round"
          fill={info.fill && info.fill !== 'none' ? info.fill : 'none'}
        />
      ))}
      {ringPaths.map((info, i) => (
        <path
          key={`r-${i}`}
          d={info.d}
          stroke={info.stroke || ringColor}
          strokeWidth={info.strokeWidth || 1.3}
          strokeDasharray="3.5 3.5"
          strokeLinecap="round"
          fill="none"
        />
      ))}
    </svg>
  );
}

export function StarComposer({
  today,
  initialEntry = null,
  initialMedia = [],
  canShareWithFriends = false,
  onSaved,
  onCleared,
  onClose,
}) {
  const { theme } = useTheme();
  const isEditing = Boolean(initialEntry);
  const defaultThreadId = theme.dayShape?.defaultThreadId ?? 'linen';
  const threadPalette = theme.dayShape?.threadPalette ?? [];

  const [text, setText] = useState(initialEntry?.text ?? '');
  const [attachments, setAttachments] = useState(initialMedia);
  const [threadId, setThreadId] = useState(
    initialEntry?.threadId ?? defaultThreadId,
  );
  const [isPreparingMedia, setIsPreparingMedia] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingMs, setRecordingMs] = useState(0);
  const isCanvasMedia = (item) => item.type === 'photo' || item.type === 'video';
  const [canvasOpen, setCanvasOpen] = useState(() =>
    initialMedia.some((item) => isCanvasMedia(item) || item.type === 'sketch'),
  );
  const [canvasTool, setCanvasTool] = useState(() =>
    initialMedia.some(isCanvasMedia) ? 'arrange' : 'draw',
  );
  const [selectedPhotoId, setSelectedPhotoId] = useState(null);
  const [shareWithFriends, setShareWithFriends] = useState(
    Boolean(initialEntry?.sharedWithFriends),
  );
  const [sealUntilMonthEnd, setSealUntilMonthEnd] = useState(
    Boolean(initialEntry?.sealedUntil),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const chunksRef = useRef([]);
  const recordStartedAtRef = useRef(0);
  const draftTimerRef = useRef(null);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(128, el.scrollHeight)}px`;
  }, [text]);

  useEffect(() => {
    let cancelled = false;

    async function hydrateDraftOrEntry() {
      try {
        const draft = await loadDraft(today.dateKey);
        if (cancelled) return;

        if (draft && (!initialEntry || draft.updatedAt > (initialEntry.updatedAt ?? 0))) {
          setText(draft.text);
          setAttachments(draft.attachments);
          setThreadId(draft.threadId ?? initialEntry?.threadId ?? defaultThreadId);
          if (
            draft.attachments.some(
              (item) =>
                item.type === 'photo' ||
                item.type === 'video' ||
                item.type === 'sketch',
            )
          ) {
            setCanvasOpen(true);
          }
        } else if (initialEntry) {
          setText(initialEntry.text ?? '');
          setAttachments(initialMedia);
          setThreadId(initialEntry.threadId ?? defaultThreadId);
        }
      } catch {
        // Keep initial state cleanly if draft lookup fails
      }
    }

    hydrateDraftOrEntry();

    return () => {
      cancelled = true;
    };
  }, [defaultThreadId, initialEntry, initialMedia, today.dateKey]);

  useEffect(() => {
    return () => {
      clearTimeout(draftTimerRef.current);
      clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
      nightHushController.resumeAfterRecording();
    };
  }, []);

  const persistDraftNow = (nextText, nextAttachments, nextThreadId) => {
    clearTimeout(draftTimerRef.current);
    saveDraft(today.dateKey, {
      text: nextText,
      attachments: nextAttachments,
      threadId: nextThreadId,
    }).catch(() => {
      // Synchronous text mirror remains intact
    });
  };

  const handleTextChange = (event) => {
    const nextText = event.target.value;
    setText(nextText);
    setErrorMsg(null);
    saveTextDraftSync(today.dateKey, nextText);

    clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      persistDraftNow(nextText, attachments, threadId);
    }, 240);
  };

  const handleSelectThread = (nextThreadId) => {
    uiSounds.playTap();
    setThreadId(nextThreadId);
    persistDraftNow(text, attachments, nextThreadId);
  };

  const handleThreadKeyDown = (event, idx) => {
    if (threadPalette.length === 0) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      const next = threadPalette[(idx + 1) % threadPalette.length];
      handleSelectThread(next.id);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      const prev =
        threadPalette[(idx - 1 + threadPalette.length) % threadPalette.length];
      handleSelectThread(prev.id);
    }
  };

  const handleMediaSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setIsPreparingMedia(true);

    try {
      const prepared = await prepareMediaAttachment(file);
      const currentMediaCount = attachments.filter(isCanvasMedia).length;
      const mediaWithCanvasLayout = {
        ...prepared,
        meta: {
          ...prepared.meta,
          layout: createCanvasPhotoLayout(currentMediaCount),
        },
      };
      setAttachments((prev) => {
        const next = [...prev, mediaWithCanvasLayout];
        persistDraftNow(text, next, threadId);
        return next;
      });
      setCanvasOpen(true);
      setCanvasTool('arrange');
      setSelectedPhotoId(mediaWithCanvasLayout.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not attach that media.',
      );
    } finally {
      setIsPreparingMedia(false);
    }
  };

  const stopRecordingTracks = () => {
    clearInterval(timerRef.current);
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    nightHushController.resumeAfterRecording();
  };

  const handleToggleVoice = async () => {
    setErrorMsg(null);

    if (isRecording) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg('Voice recording is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recordStartedAtRef.current = getNowMs();
      setRecordingMs(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const durationMs = getNowMs() - recordStartedAtRef.current;
        const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        chunksRef.current = [];
        stopRecordingTracks();
        setIsRecording(false);
        setRecordingMs(0);

        if (blob.size > 0) {
          const voiceItem = {
            id: createMediaId(),
            type: 'voice',
            blob,
            mimeType: resolvedMime,
            meta: { durationMs },
          };
          setAttachments((prev) => {
            const next = [...prev, voiceItem];
            persistDraftNow(text, next, threadId);
            return next;
          });
        }
      };

      recorder.onerror = () => {
        stopRecordingTracks();
        setIsRecording(false);
        setRecordingMs(0);
        setErrorMsg('Recording stopped unexpectedly. Please try again.');
      };

      recorderRef.current = recorder;
      nightHushController.pauseForRecording();
      recorder.start();

      timerRef.current = setInterval(() => {
        setRecordingMs(getNowMs() - recordStartedAtRef.current);
      }, 250);
    } catch {
      stopRecordingTracks();
      setIsRecording(false);
      setErrorMsg(
        'Microphone access was denied. You can still write a line or open the scrapbook.',
      );
    }
  };

  const handleRemoveAttachment = (id) => {
    setAttachments((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistDraftNow(text, next, threadId);
      return next;
    });
  };

  const handleUpdateAttachmentLayout = (id, nextLayout) => {
    setAttachments((prev) => {
      const next = prev.map((item) =>
        item.id === id
          ? { ...item, meta: { ...item.meta, layout: nextLayout } }
          : item,
      );
      persistDraftNow(text, next, threadId);
      return next;
    });
  };

  const handleUpdateSketch = (nextStrokes, nextStickers) => {
    setAttachments((prev) => {
      const existing = prev.find((item) => item.type === 'sketch');
      let next;
      if (nextStrokes.length === 0 && nextStickers.length === 0) {
        next = prev.filter((item) => item.type !== 'sketch');
      } else {
        const mimeType = 'application/vnd.yoinui.sketch+json';
        const sketchItem = {
          id: existing?.id ?? createMediaId(),
          type: 'sketch',
          blob: new Blob(
            [JSON.stringify({ strokes: nextStrokes, stickers: nextStickers })],
            { type: mimeType },
          ),
          mimeType,
          meta: { strokes: nextStrokes, stickers: nextStickers },
          createdAt: existing?.createdAt,
        };
        next = existing
          ? prev.map((item) => (item.id === existing.id ? sketchItem : item))
          : [...prev, sketchItem];
      }
      persistDraftNow(text, next, threadId);
      return next;
    });
  };

  const canvasMediaAttachments = attachments.filter(isCanvasMedia);
  const sketchAttachment = attachments.find((item) => item.type === 'sketch') ?? null;
  const sharedSketch =
    sketchAttachment?.meta &&
    ((sketchAttachment.meta.strokes?.length ?? 0) > 0 ||
      (sketchAttachment.meta.stickers?.length ?? 0) > 0)
      ? {
          strokes: sketchAttachment.meta.strokes ?? [],
          stickers: sketchAttachment.meta.stickers ?? [],
        }
      : null;
  const hasShareableSketch = Boolean(sharedSketch);
  const voiceAndOtherAttachments = attachments.filter(
    (item) => !isCanvasMedia(item) && item.type !== 'sketch',
  );
  const hasScrapbookContent =
    canvasMediaAttachments.length > 0 || Boolean(sketchAttachment);

  const unsealDateKey = getMonthEndUnsealDateKey(today.dateKey);
  const unsealDisplayDate = unsealDateKey
    ? formatDateKeyParts(unsealDateKey).displayDate
    : "month's end";

  const isEmpty = !text.trim() && attachments.length === 0;
  const willUnstitch = isEditing && isEmpty;
  const isSubmitDisabled =
    isSaving || isRecording || isPreparingMedia || (!isEditing && isEmpty);
  const starSeed = initialEntry?.seed ?? getStarSeed(today.dateKey);

  const submitLabel = isSaving
    ? willUnstitch
      ? 'Unstitching…'
      : 'Stitching…'
    : willUnstitch
      ? 'Unstitch it'
      : isEditing
        ? 'Save changes'
        : 'Stitch it';

  const handleSave = async (event) => {
    event.preventDefault();
    if (isSubmitDisabled) return;

    setErrorMsg(null);
    setIsSaving(true);

    try {
      if (willUnstitch) {
        const wasShared = Boolean(initialEntry?.sharedWithFriends);
        await clearTodayEntry(today.dateKey);
        if (wasShared && canShareWithFriends) {
          unshareSharedStar(today.dateKey).catch(() => {});
        }
        uiSounds.playUnstitch();
        onCleared?.();
        return;
      }

      const trimmedText = text.trim();
      const hasShareableContent = Boolean(trimmedText || hasShareableSketch);
      const shouldSeal = Boolean(sealUntilMonthEnd && unsealDateKey);
      const shouldShare = Boolean(
        !shouldSeal && canShareWithFriends && shareWithFriends && hasShareableContent,
      );
      const wasShared = Boolean(initialEntry?.sharedWithFriends);

      const saved = await saveTodayEntry({
        dateKey: today.dateKey,
        monthKey: today.monthKey,
        day: today.day,
        seed: starSeed,
        text,
        attachments,
        threadId,
        themeId: theme.id,
        sharedWithFriends: shouldShare,
        sealedUntil: shouldSeal ? unsealDateKey : null,
      });

      if (shouldShare) {
        publishSharedStar({
          dateKey: today.dateKey,
          text: trimmedText,
          threadId,
          stitchedTime: saved.entry?.stitchedTime ?? getLocalTimeString(),
          seed: starSeed,
          sketch: sharedSketch,
        }).catch(() => {});
      } else if (wasShared && canShareWithFriends) {
        unshareSharedStar(today.dateKey).catch(() => {});
      }

      uiSounds.playStitchComplete();
      onSaved(saved);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not update today’s star right now. Your draft is safe.',
      );
      setIsSaving(false);
    }
  };

  return (
    <UnrollSheet
      ariaLabel={
        isEditing
          ? `Edit star for ${today.displayDate}`
          : `Stitch star for ${today.displayDate}`
      }
      onClose={onClose}
    >
      <form className="star-composer" onSubmit={handleSave}>
        <div className="star-composer__topbar">
          <BackArrowButton onClick={onClose} label="Back to sky" seed={starSeed + 2} />
          <span className="star-composer__date">{today.displayDate}</span>
        </div>

        <div className="star-composer__heading-row">
          <div className="star-composer__heading-wrap">
            <h2 className="star-composer__heading">
              {isEditing ? "Today's star" : "What's today's star?"}
            </h2>
            <RoughStroke variant="underline" seed={starSeed + 4} width={174} height={12} />
          </div>
          <StitchedStar
            seed={starSeed}
            variant="saved"
            threadId={threadId}
            size={38}
            interactive={false}
          />
        </div>

        {threadPalette.length > 0 ? (
          <div
            className="star-composer__threads"
            role="radiogroup"
            aria-label="Star thread colour"
          >
            <span className="star-composer__threads-label">Thread</span>
            <div className="star-composer__swatches">
              {threadPalette.map((swatch, idx) => {
                const isSelected = swatch.id === threadId;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`${swatch.label} thread`}
                    className="star-composer__swatch-btn"
                    onClick={() => handleSelectThread(swatch.id)}
                    onKeyDown={(ev) => handleThreadKeyDown(ev, idx)}
                  >
                    <ThreadKnotSwatch
                      color={swatch.color}
                      isSelected={isSelected}
                      seed={starSeed + idx * 7}
                      ringColor={theme.colors.threadGold}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <label className="star-composer__label" htmlFor="today-star-text">
          One good thing from today
        </label>
        <textarea
          ref={textareaRef}
          id="today-star-text"
          className="star-composer__textarea"
          value={text}
          onChange={handleTextChange}
          placeholder="A warm cup of tea, a quiet walk, a laugh…"
          rows={4}
        />

        <div className="star-composer__media-controls">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            className="star-composer__file-input"
            onChange={handleMediaSelected}
          />
          <button
            type="button"
            className={
              canvasOpen
                ? 'star-composer__media-btn star-composer__media-btn--active'
                : 'star-composer__media-btn'
            }
            aria-pressed={canvasOpen}
            disabled={isPreparingMedia || isRecording}
            onClick={() => {
              uiSounds.playTap();
              if (!canvasOpen) {
                setCanvasTool(canvasMediaAttachments.length > 0 ? 'arrange' : 'draw');
              }
              setCanvasOpen((open) => !open);
            }}
          >
            <SketchIcon />
            <span>
              {canvasOpen
                ? 'Hide scrapbook'
                : hasScrapbookContent
                  ? 'Edit scrapbook'
                  : 'Scrapbook'}
            </span>
          </button>

          <button
            type="button"
            className={
              isRecording
                ? 'star-composer__media-btn star-composer__media-btn--recording'
                : 'star-composer__media-btn'
            }
            disabled={isPreparingMedia}
            onClick={handleToggleVoice}
          >
            {isRecording ? <StopIcon /> : <MicIcon />}
            <span>
              {isRecording
                ? `Stop (${formatDuration(recordingMs)})`
                : 'Record voice'}
            </span>
          </button>
        </div>

        {canvasOpen ? (
          <div className="star-composer__sketch-panel">
            <ScrapbookDrawPad
              photos={canvasMediaAttachments}
              strokes={sketchAttachment?.meta?.strokes ?? []}
              stickers={sketchAttachment?.meta?.stickers ?? []}
              onChange={({ strokes, stickers }) =>
                handleUpdateSketch(strokes, stickers)
              }
              onUpdatePhotoLayout={handleUpdateAttachmentLayout}
              onRemovePhoto={handleRemoveAttachment}
              onAddPhotoClick={() => fileInputRef.current?.click()}
              isPreparingPhoto={isPreparingMedia}
              tool={canvasTool}
              onToolChange={setCanvasTool}
              selectedPhotoId={selectedPhotoId}
              onSelectPhoto={setSelectedPhotoId}
              palette={{
                ...theme.colors,
                extraSwatches: threadPalette,
              }}
              aspectRatio="4 / 3"
              hintText="Arrange photos & short clips, sketch over them, or stamp stickers."
              ariaLabel="Star scrapbook canvas for photos, short videos, sketches, and stickers"
            />
            <button
              type="button"
              className="star-composer__sketch-done"
              onClick={() => {
                uiSounds.playTap();
                setCanvasOpen(false);
              }}
            >
              Done
            </button>
          </div>
        ) : hasScrapbookContent ? (
          <div className="star-composer__scrapbook-preview">
            <ScrapbookCanvasView
              photos={canvasMediaAttachments}
              sketchItem={sketchAttachment}
              strokes={sketchAttachment?.meta?.strokes}
              stickers={sketchAttachment?.meta?.stickers}
            />
          </div>
        ) : null}

        {voiceAndOtherAttachments.length > 0 ? (
          <div className="star-composer__attachments">
            {voiceAndOtherAttachments.map((item) => (
              <MediaAttachment
                key={item.id}
                item={item}
                onRemove={handleRemoveAttachment}
              />
            ))}
          </div>
        ) : null}

        {!willUnstitch ? (
          <div className="star-composer__share-row">
            <div className="star-composer__share-copy">
              <span className="star-composer__share-title">
                Seal until month&apos;s end
              </span>
              <p className="star-composer__share-note">
                Tucks this star shut with a ribbon until {unsealDisplayDate}.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sealUntilMonthEnd}
              aria-label="Seal until month's end"
              disabled={isSaving}
              className={
                sealUntilMonthEnd
                  ? 'star-composer__share-switch star-composer__share-switch--on'
                  : 'star-composer__share-switch'
              }
              onClick={() => {
                uiSounds.playTap();
                setSealUntilMonthEnd((prev) => {
                  const next = !prev;
                  if (next) setShareWithFriends(false);
                  return next;
                });
              }}
            >
              <span className="star-composer__share-knob" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {canShareWithFriends && !willUnstitch && !sealUntilMonthEnd ? (
          <div className="star-composer__share-row">
            <div className="star-composer__share-copy">
              <span className="star-composer__share-title">Share with friends</span>
              <p className="star-composer__share-note">
                {text.trim() || hasShareableSketch
                  ? 'Shares your text, drawings, and stickers with paired friends. Photos, clips, and voice notes stay on your device.'
                  : 'Add a line of text, drawing, or sticker to share this star.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(shareWithFriends && (text.trim() || hasShareableSketch))}
              aria-label="Share with friends"
              disabled={(!text.trim() && !hasShareableSketch) || isSaving}
              className={
                shareWithFriends && (text.trim() || hasShareableSketch)
                  ? 'star-composer__share-switch star-composer__share-switch--on'
                  : 'star-composer__share-switch'
              }
              onClick={() => {
                uiSounds.playTap();
                setShareWithFriends((prev) => {
                  const next = !prev;
                  if (next) setSealUntilMonthEnd(false);
                  return next;
                });
              }}
            >
              <span className="star-composer__share-knob" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {willUnstitch ? (
          <p className="star-composer__empty-hint">
            Saving empty will unstitch today&apos;s star so you can fill it again later.
          </p>
        ) : null}

        {errorMsg ? (
          <p className="star-composer__error" role="alert">
            {errorMsg}
          </p>
        ) : null}

        <div className="star-composer__footer">
          <div
            className={
              isSubmitDisabled
                ? 'star-composer__submit-wrap star-composer__submit-wrap--disabled'
                : 'star-composer__submit-wrap'
            }
          >
            <RoughPatch seed={starSeed + 7} tone="gold">
              <button
                type="submit"
                className="star-composer__submit-btn"
                disabled={isSubmitDisabled}
              >
                {submitLabel}
              </button>
            </RoughPatch>
          </div>
        </div>
      </form>
    </UnrollSheet>
  );
}

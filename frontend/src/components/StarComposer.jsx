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
  createMediaId,
  formatDuration,
  getNowMs,
  getSupportedAudioMimeType,
  preparePhotoAttachment,
} from '../lib/mediaUtils.js';
import { getStarSeed } from '../lib/starField.js';
import { useTheme } from '../themes/useTheme.js';
import { MediaAttachment } from './MediaAttachment.jsx';
import { RoughPatch } from './RoughPatch.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { StitchedStar } from './StitchedStar.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './StarComposer.css';

function PhotoIcon() {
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
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="M21 15l-4.5-4.5L7 19" />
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

  const handlePhotoSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setIsPreparingMedia(true);

    try {
      const prepared = await preparePhotoAttachment(file);
      setAttachments((prev) => {
        const next = [...prev, prepared];
        persistDraftNow(text, next, threadId);
        return next;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not attach that photo.');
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
      recorder.start();

      timerRef.current = setInterval(() => {
        setRecordingMs(getNowMs() - recordStartedAtRef.current);
      }, 250);
    } catch {
      stopRecordingTracks();
      setIsRecording(false);
      setErrorMsg(
        'Microphone access was denied. You can still write a line or add a photo.',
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
        await clearTodayEntry(today.dateKey);
        onCleared?.();
        return;
      }

      const saved = await saveTodayEntry({
        dateKey: today.dateKey,
        monthKey: today.monthKey,
        day: today.day,
        seed: starSeed,
        text,
        attachments,
        threadId,
        themeId: theme.id,
      });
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
          <button type="button" className="star-composer__back" onClick={onClose}>
            <span>Back</span>
            <RoughStroke variant="small-underline" seed={starSeed + 2} width={44} height={7} />
          </button>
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
            accept="image/*"
            className="star-composer__file-input"
            onChange={handlePhotoSelected}
          />
          <button
            type="button"
            className="star-composer__media-btn"
            disabled={isPreparingMedia || isRecording}
            onClick={() => fileInputRef.current?.click()}
          >
            <PhotoIcon />
            <span>{isPreparingMedia ? 'Adding photo…' : 'Add a photo'}</span>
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

        {attachments.length > 0 ? (
          <div className="star-composer__attachments">
            {attachments.map((item) => (
              <MediaAttachment
                key={item.id}
                item={item}
                onRemove={handleRemoveAttachment}
                onUpdateLayout={
                  item.type === 'photo' ? handleUpdateAttachmentLayout : undefined
                }
              />
            ))}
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

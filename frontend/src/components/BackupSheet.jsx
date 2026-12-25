import { useEffect, useId, useRef, useState } from 'react';
import {
  exportAllKeepsakeData,
  getKeepsakeSummary,
  restoreKeepsakeData,
  saveLastBackupAt,
} from '../db/database.js';
import {
  decryptKeepsakeEnvelope,
  encryptKeepsakeArchive,
  isWebCryptoAvailable,
  MIN_PASSPHRASE_LENGTH,
  parseBackupEnvelope,
  serializeKeepsakeArchive,
} from '../lib/backupCrypto.js';
import {
  buildBackupFilename,
  formatCountsSentence,
  formatKeepsakeMarkdown,
  formatKeepsakePlainJson,
  triggerFileDownload,
} from '../lib/exportFormats.js';
import { uiSounds } from '../lib/uiSounds.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { RoughPatch } from './RoughPatch.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './BackupSheet.css';

const TABS = [
  { id: 'backup', label: 'Backup' },
  { id: 'restore', label: 'Restore' },
  { id: 'export', label: 'Export' },
];

function formatBackupDate(isoString) {
  if (!isoString) return 'Unknown date';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Unknown date';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

export function BackupPanels({
  activeTab,
  onRestored,
  summary,
  onRefreshSummary,
  panelIdPrefix,
}) {
  const localUid = useId();
  const uid = panelIdPrefix ?? localUid;
  const fileInputRef = useRef(null);

  // Backup tab state
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showBackupPass, setShowBackupPass] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupError, setBackupError] = useState(null);
  const [backupDoneMessage, setBackupDoneMessage] = useState(null);

  // Restore tab state
  const [selectedFileName, setSelectedFileName] = useState('');
  const [parsedEnvelope, setParsedEnvelope] = useState(null);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [showRestorePass, setShowRestorePass] = useState(false);
  const [unlockedArchive, setUnlockedArchive] = useState(null);
  const [restoreMode, setRestoreMode] = useState('merge');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState(null);
  const [restoreDoneMessage, setRestoreDoneMessage] = useState(null);

  // Export tab state
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [exportDoneMessage, setExportDoneMessage] = useState(null);

  const webCryptoReady = isWebCryptoAvailable();

  const handleCreateBackup = async (event) => {
    event.preventDefault();
    setBackupError(null);
    setBackupDoneMessage(null);

    if (!webCryptoReady) {
      setBackupError('Encrypted backups require browser Web Crypto support.');
      return;
    }
    if ((summary?.entryCount ?? 0) === 0) {
      setBackupError('Stitch at least one star before creating a backup.');
      return;
    }
    if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
      setBackupError(
        `Choose a passphrase with at least ${MIN_PASSPHRASE_LENGTH} characters.`,
      );
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setBackupError('Those two passphrases do not match yet.');
      return;
    }

    setBackupBusy(true);
    uiSounds.playTap();
    try {
      const snapshot = await exportAllKeepsakeData();
      const archive = await serializeKeepsakeArchive(snapshot);
      const envelope = await encryptKeepsakeArchive(archive, passphrase);
      const filename = buildBackupFilename('yoinui-backup', 'yoinui');
      triggerFileDownload(
        JSON.stringify(envelope, null, 2),
        filename,
        'application/json',
      );
      saveLastBackupAt().catch(() => {});

      setPassphrase('');
      setConfirmPassphrase('');
      setShowBackupPass(false);
      setBackupDoneMessage(`Encrypted backup saved as ${filename}. Keep your passphrase safe.`);
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'Unable to create encrypted backup.',
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSelectBackupFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setRestoreError(null);
    setRestoreDoneMessage(null);
    setUnlockedArchive(null);
    setParsedEnvelope(null);
    setSelectedFileName(file.name);

    try {
      const text = await file.text();
      const parsed = parseBackupEnvelope(text);
      setParsedEnvelope(parsed);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Unable to read this backup file.',
      );
    }
  };

  const handleUnlockBackup = async (event) => {
    event.preventDefault();
    setRestoreError(null);
    setRestoreDoneMessage(null);

    if (!parsedEnvelope) {
      setRestoreError('Choose a `.yoinui` backup file first.');
      return;
    }
    if (!restorePassphrase) {
      setRestoreError('Enter your backup passphrase first.');
      return;
    }

    setUnlockBusy(true);
    uiSounds.playTap();
    try {
      const archive = await decryptKeepsakeEnvelope(parsedEnvelope, restorePassphrase);
      setUnlockedArchive(archive);
    } catch (err) {
      setUnlockedArchive(null);
      setRestoreError(
        err instanceof Error ? err.message : 'Unable to unlock this backup.',
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!unlockedArchive) return;
    setRestoreError(null);
    setRestoreDoneMessage(null);
    setRestoreBusy(true);
    uiSounds.playTap();

    try {
      const outcome = await restoreKeepsakeData(unlockedArchive, { mode: restoreMode });
      await onRefreshSummary?.();
      onRestored?.();

      setRestorePassphrase('');
      setShowRestorePass(false);
      setUnlockedArchive(null);
      setParsedEnvelope(null);
      setSelectedFileName('');

      if (outcome.mode === 'replace') {
        const starWord = outcome.entriesAdded === 1 ? 'star' : 'stars';
        setRestoreDoneMessage(
          `Replaced this sky with ${outcome.entriesAdded} ${starWord} and ${outcome.mediaRestored} attachments.`,
        );
      } else {
        const changed = outcome.entriesAdded + outcome.entriesUpdated;
        const skippedNote =
          outcome.entriesSkipped > 0
            ? ` ${outcome.entriesSkipped} existing kept.`
            : '';
        setRestoreDoneMessage(
          `Merged ${changed} ${changed === 1 ? 'star' : 'stars'} (${outcome.entriesAdded} new, ${outcome.entriesUpdated} updated).${skippedNote}`,
        );
      }
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Unable to restore this backup.',
      );
    } finally {
      setRestoreBusy(false);
    }
  };

  const handlePlainExport = async (kind) => {
    setExportError(null);
    setExportDoneMessage(null);

    if ((summary?.entryCount ?? 0) === 0) {
      setExportError('Stitch at least one star before exporting.');
      return;
    }

    setExportBusy(true);
    uiSounds.playTap();
    try {
      const snapshot = await exportAllKeepsakeData();
      if (kind === 'md') {
        const content = formatKeepsakeMarkdown(snapshot);
        const filename = buildBackupFilename('yoinui-keepsake', 'md');
        triggerFileDownload(content, filename, 'text/markdown;charset=utf-8');
        setExportDoneMessage(`Saved readable keepsake as ${filename}.`);
      } else {
        const content = formatKeepsakePlainJson(snapshot);
        const filename = buildBackupFilename('yoinui-export', 'json');
        triggerFileDownload(content, filename, 'application/json;charset=utf-8');
        setExportDoneMessage(`Saved plain JSON export as ${filename}.`);
      }
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to export right now.',
      );
    } finally {
      setExportBusy(false);
    }
  };

  const hasEntries = (summary?.entryCount ?? 0) > 0;

  return (
    <>
      {!webCryptoReady ? (
        <RoughPatch seed={89} tone="muted" className="backup-sheet__callout">
          <div className="backup-sheet__callout-inner" role="alert">
            Encrypted backups require browser Web Crypto support (available in HTTPS or
            localhost contexts). Plain exports still work below.
          </div>
        </RoughPatch>
      ) : null}

      {activeTab === 'backup' ? (
          <section
            id={`${uid}-panel-backup`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-backup`}
            className="backup-sheet__panel"
          >
            <p className="backup-sheet__copy">
              Seal all stars, photos, voice notes, and month themes into one encrypted
              `.yoinui` file on your device. Without your passphrase, nobody can open it.
            </p>

            <form className="backup-sheet__form" onSubmit={handleCreateBackup} noValidate>
              <div className="backup-sheet__field">
                <label className="backup-sheet__label" htmlFor={`${uid}-pass`}>
                  Passphrase (at least {MIN_PASSPHRASE_LENGTH} characters)
                </label>
                <div className="backup-sheet__pass-row">
                  <input
                    id={`${uid}-pass`}
                    type={showBackupPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="backup-sheet__input"
                    value={passphrase}
                    onChange={(event) => {
                      setPassphrase(event.target.value);
                      setBackupError(null);
                      setBackupDoneMessage(null);
                    }}
                    disabled={backupBusy || !webCryptoReady}
                    placeholder="Enter a memorable phrase…"
                  />
                  <button
                    type="button"
                    className="backup-sheet__toggle"
                    onClick={() => setShowBackupPass((v) => !v)}
                    aria-label={showBackupPass ? 'Hide passphrase' : 'Show passphrase'}
                  >
                    {showBackupPass ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div className="backup-sheet__field">
                <label className="backup-sheet__label" htmlFor={`${uid}-pass-confirm`}>
                  Confirm passphrase
                </label>
                <input
                  id={`${uid}-pass-confirm`}
                  type={showBackupPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="backup-sheet__input"
                  value={confirmPassphrase}
                  onChange={(event) => {
                    setConfirmPassphrase(event.target.value);
                    setBackupError(null);
                    setBackupDoneMessage(null);
                  }}
                  disabled={backupBusy || !webCryptoReady}
                  placeholder="Type it once more…"
                />
              </div>

              {backupError ? (
                <p className="backup-sheet__message backup-sheet__message--error" role="alert">
                  {backupError}
                </p>
              ) : null}

              {backupDoneMessage ? (
                <p className="backup-sheet__message backup-sheet__message--success" role="status">
                  {backupDoneMessage}
                </p>
              ) : null}

              <div className="backup-sheet__primary-wrap">
                <RoughPatch seed={131} tone="gold">
                  <button
                    type="submit"
                    className="backup-sheet__primary-btn"
                    disabled={backupBusy || !webCryptoReady || !hasEntries}
                  >
                    {backupBusy ? 'Sealing backup…' : 'Save encrypted backup'}
                  </button>
                </RoughPatch>
              </div>
            </form>
          </section>
        ) : null}

        {activeTab === 'restore' ? (
          <section
            id={`${uid}-panel-restore`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-restore`}
            className="backup-sheet__panel"
          >
            <p className="backup-sheet__copy">
              Pick a `.yoinui` backup file and unlock it with its passphrase to inspect
              what&apos;s inside before changing anything on this device.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".yoinui,application/json"
              className="backup-sheet__file-hidden"
              onChange={handleSelectBackupFile}
            />

            <div className="backup-sheet__file-row">
              <button
                type="button"
                className="backup-sheet__ghost-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={unlockBusy || restoreBusy}
              >
                {selectedFileName ? 'Choose another file' : 'Choose .yoinui file'}
              </button>
              <span className="backup-sheet__file-name">
                {selectedFileName || 'No file chosen yet'}
              </span>
            </div>

            {parsedEnvelope && !unlockedArchive ? (
              <form className="backup-sheet__form" onSubmit={handleUnlockBackup} noValidate>
                <div className="backup-sheet__field">
                  <label className="backup-sheet__label" htmlFor={`${uid}-unlock-pass`}>
                    Backup passphrase
                  </label>
                  <div className="backup-sheet__pass-row">
                    <input
                      id={`${uid}-unlock-pass`}
                      type={showRestorePass ? 'text' : 'password'}
                      autoComplete="current-password"
                      className="backup-sheet__input"
                      value={restorePassphrase}
                      onChange={(event) => {
                        setRestorePassphrase(event.target.value);
                        setRestoreError(null);
                      }}
                      disabled={unlockBusy || !webCryptoReady}
                      placeholder="Enter passphrase to unlock…"
                    />
                    <button
                      type="button"
                      className="backup-sheet__toggle"
                      onClick={() => setShowRestorePass((v) => !v)}
                      aria-label={showRestorePass ? 'Hide passphrase' : 'Show passphrase'}
                    >
                      {showRestorePass ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                <div>
                  <button
                    type="submit"
                    className="backup-sheet__ghost-btn"
                    disabled={unlockBusy || !webCryptoReady}
                  >
                    {unlockBusy ? 'Unlocking…' : 'Unlock backup'}
                  </button>
                </div>
              </form>
            ) : null}

            {unlockedArchive ? (
              <div className="backup-sheet__unlocked">
                <RoughPatch seed={149} tone="muted" className="backup-sheet__callout">
                  <div className="backup-sheet__preview">
                    <p className="backup-sheet__preview-title">
                      Backup opened · {formatBackupDate(unlockedArchive.exportedAt)}
                    </p>
                    <p className="backup-sheet__preview-meta">
                      {unlockedArchive.counts.entries}{' '}
                      {unlockedArchive.counts.entries === 1 ? 'star' : 'stars'} ·{' '}
                      {unlockedArchive.counts.media}{' '}
                      {unlockedArchive.counts.media === 1 ? 'attachment' : 'attachments'} ·{' '}
                      {unlockedArchive.counts.months}{' '}
                      {unlockedArchive.counts.months === 1 ? 'month' : 'months'}
                    </p>
                  </div>
                </RoughPatch>

                <fieldset className="backup-sheet__radios">
                  <legend className="backup-sheet__label">How should it restore?</legend>

                  <label className="backup-sheet__radio-row">
                    <input
                      type="radio"
                      name={`${uid}-restore-mode`}
                      value="merge"
                      checked={restoreMode === 'merge'}
                      onChange={() => setRestoreMode('merge')}
                      disabled={restoreBusy}
                    />
                    <span>
                      <strong>Merge with this sky</strong>
                      <small>Adds missing stars and keeps whichever day is newer.</small>
                    </span>
                  </label>

                  <label className="backup-sheet__radio-row">
                    <input
                      type="radio"
                      name={`${uid}-restore-mode`}
                      value="replace"
                      checked={restoreMode === 'replace'}
                      onChange={() => setRestoreMode('replace')}
                      disabled={restoreBusy}
                    />
                    <span>
                      <strong>Replace this sky</strong>
                      <small>Clears stars currently on this device and restores only this backup.</small>
                    </span>
                  </label>
                </fieldset>

                {restoreMode === 'replace' ? (
                  <p className="backup-sheet__message backup-sheet__message--warn">
                    Replacing will erase stars currently stored on this device that are not in
                    this backup.
                  </p>
                ) : null}

                <div className="backup-sheet__primary-wrap">
                  <RoughPatch seed={167} tone="gold">
                    <button
                      type="button"
                      className="backup-sheet__primary-btn"
                      onClick={handleConfirmRestore}
                      disabled={restoreBusy}
                    >
                      {restoreBusy ? 'Stitching sky back…' : 'Restore sky'}
                    </button>
                  </RoughPatch>
                </div>
              </div>
            ) : null}

            {restoreError ? (
              <p className="backup-sheet__message backup-sheet__message--error" role="alert">
                {restoreError}
              </p>
            ) : null}

            {restoreDoneMessage ? (
              <p className="backup-sheet__message backup-sheet__message--success" role="status">
                {restoreDoneMessage}
              </p>
            ) : null}
          </section>
        ) : null}

        {activeTab === 'export' ? (
          <section
            id={`${uid}-panel-export`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-export`}
            className="backup-sheet__panel"
          >
            <p className="backup-sheet__copy">
              Download readable copies for yourself. Unlike `.yoinui` backups, these
              exports are <strong>plain text and not encrypted</strong>.
            </p>

            <div className="backup-sheet__export-actions">
              <button
                type="button"
                className="backup-sheet__export-btn"
                onClick={() => handlePlainExport('md')}
                disabled={exportBusy || !hasEntries}
              >
                <span className="backup-sheet__export-title">Download keepsake (.md)</span>
                <span className="backup-sheet__export-sub">
                  A readable Markdown notebook grouped month by month.
                </span>
              </button>

              <button
                type="button"
                className="backup-sheet__export-btn"
                onClick={() => handlePlainExport('json')}
                disabled={exportBusy || !hasEntries}
              >
                <span className="backup-sheet__export-title">Download plain data (.json)</span>
                <span className="backup-sheet__export-sub">
                  Your star notes, dates, themes, and attachment metadata.
                </span>
              </button>
            </div>

            {exportError ? (
              <p className="backup-sheet__message backup-sheet__message--error" role="alert">
                {exportError}
              </p>
            ) : null}

            {exportDoneMessage ? (
              <p className="backup-sheet__message backup-sheet__message--success" role="status">
                {exportDoneMessage}
              </p>
            ) : null}
          </section>
      ) : null}
    </>
  );
}

export function BackupSheet({ onRestored, onClose }) {
  const uid = useId();
  const [activeTab, setActiveTab] = useState('backup');
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      try {
        const result = await getKeepsakeSummary();
        if (!cancelled) {
          setSummary(result);
          setSummaryError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSummaryError(
            err instanceof Error ? err.message : 'Unable to read local sky counts.',
          );
        }
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      }
    }

    loadSummary();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshSummary = async () => {
    try {
      const next = await getKeepsakeSummary();
      setSummary(next);
      setSummaryError(null);
    } catch {
      // Keep prior summary state if refresh fails
    }
  };

  const handleTabKeyDown = (event, index) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (index + delta + TABS.length) % TABS.length;
    const nextId = TABS[nextIdx].id;
    setActiveTab(nextId);
    document.getElementById(`${uid}-tab-${nextId}`)?.focus();
  };

  return (
    <UnrollSheet ariaLabel="Backup, restore and export" onClose={onClose}>
      <div className="backup-sheet">
        <div className="backup-sheet__topbar">
          <BackArrowButton onClick={onClose} label="Back to sky" seed={43} />
        </div>

        <header className="backup-sheet__header">
          <h2 className="backup-sheet__title">Keep your sky safe</h2>
          <RoughStroke variant="underline" seed={71} width={196} height={13} />
          <p className="backup-sheet__subtitle" role="status">
            {summaryLoading
              ? 'Counting stitched stars…'
              : summaryError
                ? summaryError
                : formatCountsSentence(summary ?? { entryCount: 0, mediaCount: 0 })}
          </p>
        </header>

        <div className="backup-sheet__tabs" role="tablist" aria-label="Backup actions">
          {TABS.map((tab, index) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${uid}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${uid}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                className={
                  selected
                    ? 'backup-sheet__tab backup-sheet__tab--active'
                    : 'backup-sheet__tab'
                }
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
              >
                <span>{tab.label}</span>
                {selected ? (
                  <RoughStroke
                    variant="small-underline"
                    seed={101 + index * 7}
                    width={52}
                    height={7}
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <BackupPanels
          activeTab={activeTab}
          onRestored={onRestored}
          summary={summary}
          onRefreshSummary={refreshSummary}
          panelIdPrefix={uid}
        />
      </div>
    </UnrollSheet>
  );
}

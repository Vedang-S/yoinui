import { useEffect, useId, useState } from 'react';
import {
  getCachedFriends,
  getFriendIdentity,
  saveFriendsDisplaySettings,
} from '../db/database.js';
import {
  fetchFriendsList,
  pairWithFriendCode,
  registerOrUpdateFriendProfile,
  removeFriend,
} from '../lib/friendsClient.js';
import { uiSounds } from '../lib/uiSounds.js';
import { BackArrowButton } from './BackArrowButton.jsx';
import { RoughStroke } from './RoughStroke.jsx';
import { UnrollSheet } from './UnrollSheet.jsx';
import './FriendsSheet.css';

export function FriendsSheet({
  showFriendsOnCalendar,
  onFriendsDisplayChange,
  onCircleUpdated,
  onClose,
}) {
  const uid = useId();
  const [identity, setIdentity] = useState(null);
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const [displayName, setDisplayName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [pairBusy, setPairBusy] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [localId, cached] = await Promise.all([
          getFriendIdentity(),
          getCachedFriends(),
        ]);
        if (cancelled) return;
        setIdentity(localId);
        setDisplayName(localId?.displayName ?? '');
        setFriends(cached);

        if (localId?.registered && (typeof navigator === 'undefined' || navigator.onLine)) {
          try {
            const fresh = await fetchFriendsList();
            if (!cancelled) {
              setFriends(fresh.friends);
            }
          } catch {
            // Keep cached friends list visible quietly if server is unreachable
          }
        }
      } catch {
        // Keep safe defaults
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleCalendar = () => {
    const next = !showFriendsOnCalendar;
    uiSounds.playTap();
    setErrorMsg(null);
    onFriendsDisplayChange?.(next);
    saveFriendsDisplaySettings({ showOnCalendar: next }).catch((err) => {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save friends sky preference.',
      );
    });
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    if (profileBusy) return;
    uiSounds.playTap();
    setErrorMsg(null);
    setStatusMsg(null);
    setProfileBusy(true);
    try {
      const updated = await registerOrUpdateFriendProfile(displayName);
      setIdentity(updated);
      setDisplayName(updated.displayName);
      setRenaming(false);
      setStatusMsg(
        identity?.registered
          ? 'Updated your name for your circle.'
          : `Your friend code ${updated.friendCode} is ready.`,
      );
      onCircleUpdated?.(updated);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save your friend profile.',
      );
    } finally {
      setProfileBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!identity?.friendCode) return;
    uiSounds.playTap();
    try {
      await navigator.clipboard?.writeText(identity.friendCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setStatusMsg(`Share code: ${identity.friendCode}`);
    }
  };

  const handlePairFriend = async (event) => {
    event.preventDefault();
    if (pairBusy) return;
    uiSounds.playTap();
    setErrorMsg(null);
    setStatusMsg(null);
    setPairBusy(true);
    try {
      const result = await pairWithFriendCode(friendCodeInput);
      setFriends(result.friends);
      setFriendCodeInput('');
      setStatusMsg(
        result.friend
          ? `Paired with ${result.friend.displayName}.`
          : 'Friend added to your circle.',
      );
      onCircleUpdated?.(identity);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not pair with that friend code.',
      );
    } finally {
      setPairBusy(false);
    }
  };

  const handleRemoveFriend = async (friendId, name) => {
    if (removingId) return;
    uiSounds.playTap();
    setErrorMsg(null);
    setStatusMsg(null);
    setRemovingId(friendId);
    try {
      const result = await removeFriend(friendId);
      setFriends(result.friends);
      setStatusMsg(`Removed ${name} from your circle.`);
      onCircleUpdated?.(identity);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not remove that friend.',
      );
    } finally {
      setRemovingId(null);
    }
  };

  const isRegistered = Boolean(identity?.registered && identity?.friendCode);

  return (
    <UnrollSheet ariaLabel="Friends" onClose={onClose}>
      <div className="friends-sheet">
        <div className="friends-sheet__topbar">
          <BackArrowButton onClick={onClose} label="Back to sky" seed={89} />
        </div>

        <header className="friends-sheet__header">
          <h2 className="friends-sheet__title">Friends</h2>
          <RoughStroke variant="underline" seed={97} width={132} height={13} />
          <p className="friends-sheet__subtitle">
            Share chosen stars gently with a small circle. Nothing leaves your device
            unless you switch sharing on for a day.
          </p>
        </header>

        {isOffline ? (
          <p className="friends-sheet__notice" role="status">
            You&apos;re offline right now. Showing your cached circle until you reconnect.
          </p>
        ) : null}

        <section className="friends-sheet__section">
          <div className="friends-sheet__switch-row">
            <div className="friends-sheet__switch-copy">
              <h3 className="friends-sheet__section-title">
                Show friends&apos; stars on my sky
              </h3>
              <p className="friends-sheet__note">
                Display quiet marks from friends on shared dates. Turn off anytime to see
                only your own stars.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showFriendsOnCalendar}
              aria-label="Show friends' stars on my sky"
              className={
                showFriendsOnCalendar
                  ? 'friends-sheet__switch friends-sheet__switch--on'
                  : 'friends-sheet__switch'
              }
              onClick={handleToggleCalendar}
            >
              <span className="friends-sheet__switch-knob" aria-hidden="true" />
            </button>
          </div>
        </section>

        <div className="friends-sheet__divider" aria-hidden="true" />

        <section className="friends-sheet__section">
          <h3 className="friends-sheet__section-title">Your friend code</h3>
          {loading ? (
            <p className="friends-sheet__note">Checking your circle…</p>
          ) : !isRegistered || renaming ? (
            <form className="friends-sheet__form" onSubmit={handleSaveProfile}>
              <label htmlFor={`${uid}-name`} className="friends-sheet__label">
                {renaming ? 'New display name' : 'What should friends call you?'}
              </label>
              <div className="friends-sheet__input-row">
                <input
                  id={`${uid}-name`}
                  type="text"
                  maxLength={32}
                  className="friends-sheet__input"
                  placeholder="e.g. Mina"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
                <button
                  type="submit"
                  className="friends-sheet__btn"
                  disabled={profileBusy || !displayName.trim()}
                >
                  {profileBusy
                    ? 'Saving…'
                    : renaming
                      ? 'Save name'
                      : 'Create code'}
                </button>
              </div>
              {renaming ? (
                <button
                  type="button"
                  className="friends-sheet__link"
                  onClick={() => {
                    uiSounds.playTap();
                    setRenaming(false);
                    setDisplayName(identity?.displayName ?? '');
                  }}
                >
                  Cancel
                </button>
              ) : (
                <p className="friends-sheet__note">
                  No email or password needed. Your private key stays inside your device
                  and encrypted backups.
                </p>
              )}
            </form>
          ) : (
            <div className="friends-sheet__code-card">
              <div className="friends-sheet__code-meta">
                <span className="friends-sheet__name">{identity.displayName}</span>
                <span className="friends-sheet__code">{identity.friendCode}</span>
              </div>
              <div className="friends-sheet__code-actions">
                <button
                  type="button"
                  className="friends-sheet__btn"
                  onClick={handleCopyCode}
                >
                  {copiedCode ? 'Copied' : 'Copy code'}
                </button>
                <button
                  type="button"
                  className="friends-sheet__link"
                  onClick={() => {
                    uiSounds.playTap();
                    setRenaming(true);
                  }}
                >
                  Rename
                </button>
              </div>
            </div>
          )}
        </section>

        {isRegistered ? (
          <>
            <div className="friends-sheet__divider" aria-hidden="true" />

            <section className="friends-sheet__section">
              <h3 className="friends-sheet__section-title">Add a friend</h3>
              <form className="friends-sheet__form" onSubmit={handlePairFriend}>
                <label htmlFor={`${uid}-code`} className="friends-sheet__label">
                  Enter their friend code
                </label>
                <div className="friends-sheet__input-row">
                  <input
                    id={`${uid}-code`}
                    type="text"
                    className="friends-sheet__input friends-sheet__input--code"
                    placeholder="SKY-4H8K"
                    value={friendCodeInput}
                    onChange={(event) => setFriendCodeInput(event.target.value)}
                    autoCapitalize="characters"
                    spellCheck={false}
                  />
                  <button
                    type="submit"
                    className="friends-sheet__btn"
                    disabled={pairBusy || !friendCodeInput.trim()}
                  >
                    {pairBusy ? 'Pairing…' : 'Pair'}
                  </button>
                </div>
              </form>
            </section>

            <div className="friends-sheet__divider" aria-hidden="true" />

            <section className="friends-sheet__section">
              <h3 className="friends-sheet__section-title">Your circle</h3>
              {friends.length === 0 ? (
                <p className="friends-sheet__note">
                  No friends paired yet. Trade codes to see each other&apos;s shared stars.
                </p>
              ) : (
                <ul className="friends-sheet__list">
                  {friends.map((friend) => (
                    <li key={friend.deviceId} className="friends-sheet__friend-row">
                      <div className="friends-sheet__friend-info">
                        <span className="friends-sheet__name">{friend.displayName}</span>
                        <span className="friends-sheet__friend-code">
                          {friend.friendCode}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="friends-sheet__link friends-sheet__link--soft"
                        disabled={removingId === friend.deviceId}
                        onClick={() =>
                          handleRemoveFriend(friend.deviceId, friend.displayName)
                        }
                      >
                        {removingId === friend.deviceId ? 'Removing…' : 'Remove'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}

        {statusMsg ? (
          <p className="friends-sheet__status" role="status">
            {statusMsg}
          </p>
        ) : null}
        {errorMsg ? (
          <p className="friends-sheet__error" role="alert">
            {errorMsg}
          </p>
        ) : null}
      </div>
    </UnrollSheet>
  );
}

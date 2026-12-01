import { useEffect, useState } from 'react';

/**
 * The install id the background worker made (chrome.storage `installId`), or
 * "" until it is read. The feedback page gets it, with the version, so a
 * message can be matched to the version it is about and to what that install
 * used.
 */
export default function useInstallId() {
  const [installId, setInstallId] = useState('');
  useEffect(() => {
    chrome.storage.local
      .get('installId')
      .then((stored) => setInstallId(typeof stored.installId === 'string' ? stored.installId : ''))
      .catch(() => {});
  }, []);
  return installId;
}

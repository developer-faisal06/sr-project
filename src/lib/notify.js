import { toast as sonnerToast } from 'sonner';

export const notifySuccess = (title, text = '') => {
  sonnerToast.success(title, { description: text, position: 'top-center' });
  return Promise.resolve(true);
};

export const notifyError = (title, text = '') => {
  sonnerToast.error(title, { description: text, position: 'top-center' });
  return Promise.resolve(true);
};

export const notifyWarning = (title, text = '', position = 'top-center') => {
  sonnerToast.warning(title, { description: text, position: 'top-center' });
  return Promise.resolve(true);
};

// In-app confirmation built on a sonner action toast — the same pattern
// commit 743d1ae introduced for logout. The previous implementation used
// native window.confirm(), which is suppressed in WebView/in-app browsers
// and auto-dismissed (returns false) under browser automation, so every
// action gated on it (Delete Plan, Delete User, Close Ticket, ...) aborted
// silently without ever showing a prompt. Resolves true only when the user
// explicitly taps the confirm action; cancel, dismiss and auto-close all
// resolve false, so a vanished prompt can never approve anything.
export const notifyConfirm = (title, text = '', confirmText = 'Yes, Proceed') => {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    sonnerToast.warning(title, {
      description: text,
      position: 'top-center',
      duration: 20000,
      action: { label: confirmText, onClick: () => settle(true) },
      cancel: { label: 'Cancel', onClick: () => settle(false) },
      onDismiss: () => settle(false),
      onAutoClose: () => settle(false)
    });
  });
};

export default { notifySuccess, notifyError, notifyWarning, notifyConfirm };

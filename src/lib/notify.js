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

export const notifyConfirm = async (title, text = '', confirmText = 'Yes, Proceed') => {
  return window.confirm(title + '\n\n' + text);
};

export default { notifySuccess, notifyError, notifyWarning, notifyConfirm };

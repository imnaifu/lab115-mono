/** Focus goes to the box itself: the browser would pick its first button and draw a ring around it. */
export const openBox = (box: HTMLDialogElement | null) => { box?.showModal(); box?.focus(); };

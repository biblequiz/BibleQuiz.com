import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AuthManager } from "types/AuthManager";
import { useModalDialog } from "hooks/useModalDialog";
import FontAwesomeIcon from "components/FontAwesomeIcon";
import { installFeedbackBridge, openFeedbackWindow, prefersSheet, type FeedbackBridge } from "utils/feedback/FeedbackBridge";
import FeedbackForm from "./FeedbackForm";

const sheetAttribute = "data-feedback-sheet";

interface Props {
    /** In the phone menu: a full-width button. */
    mobile?: boolean;
}

/**
 * The Give feedback button, in the header on a computer and in the menu on a phone. It also makes this page's bridge, which the separate feedback
 * window uses for the context, the screenshots and the calls to the API. On a phone, or when the browser blocks the window, the form opens in a
 * full-screen sheet over the page instead, left out of its screenshots.
 *
 * An open modal dialog makes the rest of the page inert, this button included, and nothing outside the dialog can be clicked: not even something in
 * the top layer, such as a popover (BibleQuiz.com#3024). So while one is open, the header's button also puts a copy of itself inside the top-most
 * dialog, over the header button (in a corner when the header has none, as on a phone, or the dialog's box covers it). It is left out of screenshots,
 * like the sheet.
 * Starlight's search gets no copy: it closes on any click outside its box, and on a phone its Cancel is where the copy would go.
 * Nor does the Menu: it has its own Give feedback button, and on a phone its Close is where the copy would go (ModernApps#2663).
 */
export default function FeedbackButton({ mobile = false }: Props) {
    const auth = AuthManager.useNanoStore();
    const bridge = useRef<FeedbackBridge | null>(null);
    const [sheetOpen, setSheetOpen] = useState(false);
    // Only the header's button does it, so the phone menu's doesn't add a second copy.
    const dialog = useTopModalDialog(!mobile);
    const button = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        bridge.current = installFeedbackBridge(auth);
    }, [auth]);

    const open = () => {
        if (prefersSheet() || !openFeedbackWindow()) {
            // The phone menu or the Menu, where this button is, closes first: a screenshot is of the page, not the menu.
            document.querySelector<HTMLButtonElement>('starlight-menu-button[aria-expanded="true"] button')?.click();
            document.querySelector<HTMLDialogElement>("#bq-menu-dialog[open]")?.close();
            setSheetOpen(true);
        }
    };

    return (
        <>
            <button
                ref={button}
                type="button"
                className={mobile ? "btn btn-outline w-full mt-2" : "btn btn-ghost btn-sm"}
                onClick={open}
                data-test="feedback-open">
                <FontAwesomeIcon icon="fas faCommentDots" />
                <span>Give feedback</span>
            </button>
            {/* Not in the Menu: it has its own Give feedback button, and the copy's corner is its Close button. */}
            {dialog && dialog.id !== "bq-menu-dialog" && <DialogCopy dialog={dialog} headerButton={button} onClick={open} />}
            {/* On the body: the header's button is hidden on a phone, and a dialog in something hidden doesn't show even when it's modal. */}
            {sheetOpen && createPortal(<FeedbackSheet getBridge={() => bridge.current} onClose={() => setSheetOpen(false)} />, document.body)}
        </>
    );
}

/** Where the copy goes, in viewport pixels. */
interface CopyPlace {
    top: number;
    left: number;
    /** Just the icon, in the top left corner: the dialog's box covers both other places. */
    iconOnly: boolean;
}

/**
 * The copy of the button inside `dialog`. It goes over `headerButton` when that shows and the dialog's box doesn't cover it, else in the top right
 * corner when the box doesn't reach there. A daisyUI box can be as tall as the screen (its max height is 100vh), and its close button is in its top
 * right corner, so when the box covers both places the copy is just the icon, in the top left corner. It is in an element of its own, which it adds
 * to the dialog and takes out again, so the code that owns the dialog can change its contents without breaking React here. Its clicks go no further
 * than that element: a dialog that closes on a click outside its box would otherwise close.
 */
function DialogCopy({ dialog, headerButton, onClick }: { dialog: HTMLDialogElement; headerButton: RefObject<HTMLButtonElement | null>; onClick: () => void }) {
    const [holder, setHolder] = useState<HTMLElement | null>(null);
    const [place, setPlace] = useState<CopyPlace | null>(null);
    const copy = useRef<HTMLButtonElement>(null);
    const labelledWidth = useRef(0);

    useLayoutEffect(() => {
        const element = document.createElement("div");
        element.setAttribute("data-report-exclude", "");
        // No box of its own, so it takes no place in the dialog's layout (a daisyUI modal is a grid).
        element.style.display = "contents";
        dialog.append(element);
        setHolder(element);
        return () => element.remove();
    }, [dialog]);

    useLayoutEffect(() => {
        if (!holder) {
            return;
        }

        // The box's layout position, not its transformed one: it is still growing into place while the dialog opens.
        const box = Array.from(dialog.children).find((child): child is HTMLElement => child instanceof HTMLElement && child.classList.contains("modal-box"));
        const measure = () => {
            const button = copy.current;
            if (!button) {
                return;
            }

            if (!button.classList.contains("btn-square")) {
                labelledWidth.current = button.offsetWidth;
            }

            const width = labelledWidth.current;
            const height = button.offsetHeight;
            const gap = 4;
            const clear = (left: number, top: number) => !box
                || left + width + gap <= box.offsetLeft || left >= box.offsetLeft + box.offsetWidth + gap
                || top + height + gap <= box.offsetTop || top >= box.offsetTop + box.offsetHeight + gap;
            const header = headerButton.current?.getBoundingClientRect();
            if (header && header.width > 0 && clear(header.left, header.top)) {
                setPlace({ top: header.top, left: header.left, iconOnly: false });
            }
            else if (clear(dialog.clientWidth - 8 - width, gap)) {
                setPlace({ top: gap, left: dialog.clientWidth - 8 - width, iconOnly: false });
            }
            else {
                setPlace({ top: gap, left: gap, iconOnly: true });
            }
        };

        measure();
        // A box grows as its content loads.
        const observer = new ResizeObserver(measure);
        if (box) {
            observer.observe(box);
        }

        window.addEventListener("resize", measure);
        return () => {
            observer.disconnect();
            window.removeEventListener("resize", measure);
        };
    }, [holder, dialog, headerButton]);

    if (!holder) {
        return null;
    }

    return createPortal(
        <button
            ref={copy}
            type="button"
            className={`btn btn-sm fixed top-1 right-2 z-10 shadow-md${place?.iconOnly ? " btn-square" : ""}`}
            // No margin: in a page's text, Starlight puts a margin above each element that follows another.
            style={place ? { margin: 0, top: place.top, left: place.left, right: "auto" } : { margin: 0 }}
            aria-label={place?.iconOnly ? "Give feedback" : undefined}
            title={place?.iconOnly ? "Give feedback" : undefined}
            onClick={event => {
                event.stopPropagation();
                onClick();
            }}
            data-report-exclude=""
            data-test="feedback-open-in-dialog">
            <FontAwesomeIcon icon="fas faCommentDots" />
            {!place?.iconOnly && <span>Give feedback</span>}
        </button>,
        holder);
}

/**
 * The modal dialog on top, or null when none is open. Dialogs are opened in many ways (useModalDialog, showModal() in a ref, Astro scripts), so it
 * watches the page for any <dialog> that opens or closes, or leaves the page while open. The last one opened is the one on top (dialogs already open
 * when it starts are taken in page order, which is only a guess). Null too when that is a feedback sheet or Starlight's search.
 */
function useTopModalDialog(enabled: boolean): HTMLDialogElement | null {
    const [top, setTop] = useState<HTMLDialogElement | null>(null);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        const isModal = (dialog: HTMLDialogElement) => dialog.isConnected && dialog.matches(":modal");
        const stack = Array.from(document.querySelectorAll("dialog")).filter(isModal);
        const update = () => {
            for (let i = stack.length - 1; i >= 0; i--) {
                if (!isModal(stack[i])) {
                    stack.splice(i, 1);
                }
            }

            // Over the feedback sheet (either button's), no copy is needed; for the search, see FeedbackButton.
            const last = stack.at(-1) ?? null;
            setTop(last && (last.hasAttribute(sheetAttribute) || last.closest("site-search")) ? null : last);
        };

        const observer = new MutationObserver(records => {
            let changed = false;
            for (const record of records) {
                if (record.type === "attributes" && record.target instanceof HTMLDialogElement) {
                    // Last, even if it was already there: closed and opened again in one go, it is now on top.
                    if (isModal(record.target)) {
                        const index = stack.indexOf(record.target);
                        if (index !== -1) {
                            stack.splice(index, 1);
                        }

                        stack.push(record.target);
                    }

                    changed = true;
                }
                else if (record.type === "childList" && record.removedNodes.length > 0 && stack.some(dialog => !dialog.isConnected)) {
                    // An open dialog left the page.
                    changed = true;
                }
            }

            if (changed) {
                update();
            }
        });
        observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
        update();
        return () => observer.disconnect();
    }, [enabled]);

    return top;
}

function FeedbackSheet({ getBridge, onClose }: { getBridge: () => FeedbackBridge | null; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const dirty = useRef(false);
    const [busy, setBusy] = useState(false);
    const close = useCallback(() => {
        if (busy) {
            return;
        }

        if (!dirty.current || window.confirm("Close without sending your feedback?")) {
            onClose();
        }
    }, [onClose, busy]);
    // Escape doesn't close it while a send is under way.
    useModalDialog(dialog, close, busy);

    return (
        <dialog ref={dialog} className="modal" data-report-exclude="" {...{ [sheetAttribute]: "" }} onCancel={event => { event.preventDefault(); close(); }}>
            <div className="modal-box w-full max-w-lg max-h-[100dvh] sm:max-h-[90vh] h-full sm:h-auto rounded-none sm:rounded-box">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="text-lg font-bold m-0">Give feedback</h2>
                    <button type="button" className="btn btn-sm btn-ghost" aria-label="Close" disabled={busy} onClick={close}>✕</button>
                </div>
                <FeedbackForm
                    getBridge={getBridge}
                    lostText="Reload the page and open Give feedback again."
                    onClose={onClose}
                    onCancel={close}
                    onBusyChange={setBusy}
                    onDirtyChange={value => { dirty.current = value; }} />
            </div>
        </dialog>
    );
}

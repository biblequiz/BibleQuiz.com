import { useEffect, useRef } from "react";

/**
 * When the "new look" note stops, after the site's redesign launched: the end of Jan 17, 2027,
 * US Pacific time. The pages that show it check this at build time, and `main` is rebuilt every few
 * hours, so the note stops appearing within hours of it. Delete this component once it has passed.
 */
const SHOW_UNTIL = new Date("2027-01-18T00:00:00-08:00");

/** Remembers that this browser dismissed the note, on every page that shows it. */
const DISMISSED_STORAGE_KEY = "bq-new-look-dismissed";

/** True while the note should still be shown (checked at build time by the pages that show it). */
export function isNewLookDialogActive(now: Date = new Date()): boolean {
    return now < SHOW_UNTIL;
}

function isDismissed(): boolean {
    try {
        return localStorage.getItem(DISMISSED_STORAGE_KEY) !== null;
    }
    catch {
        return false;
    }
}

function rememberDismissed(): void {
    try {
        localStorage.setItem(DISMISSED_STORAGE_KEY, new Date().toISOString());
    }
    catch {
        // Without storage it may show again on the next visit, which is all that is lost.
    }
}

interface Props {
    /** The page showing it: on the Event List, the Event List pointer says the visitor is already there. */
    page: "home" | "events";
}

/**
 * Tells returning visitors why the site looks different and where the most-used things moved.
 * Shown once per browser: closing it in any way (Got it, Escape, a tap outside) dismisses it for
 * good. It stays above any dialog that opens after it (such as the Event List's Set Default
 * Location), except the feedback sheet and search, which the visitor opens on purpose.
 */
export default function NewLookDialog({ page }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog || isDismissed()) {
            return;
        }

        let dismissed = false;
        const dismiss = () => {
            if (dismissed) {
                return;
            }

            dismissed = true;
            rememberDismissed();
            cleanup();
            if (dialog.open) {
                dialog.close();
            }
        };

        // Another dialog opened later paints above this one; reopening moves this one back on top.
        // Transitions are off while it does, so it doesn't fade out and back in.
        const box = dialog.querySelector<HTMLElement>(".modal-box");
        const reopen = () => {
            dialog.style.transition = "none";
            if (box) {
                box.style.transition = "none";
            }

            dialog.close();
            dialog.showModal();
            // A timeout, not an animation frame: frames don't run in a background tab, which would
            // leave transitions off.
            setTimeout(() => {
                dialog.style.transition = "";
                if (box) {
                    box.style.transition = "";
                }
            }, 100);
        };

        const isModal = (d: HTMLDialogElement) => d.isConnected && d.matches(":modal");
        const observer = new MutationObserver(records => {
            for (const record of records) {
                const other = record.target;
                if (other instanceof HTMLDialogElement
                    && other !== dialog
                    && isModal(other)
                    && !other.hasAttribute("data-feedback-sheet")
                    && !other.closest("site-search")) {
                    reopen();
                    return;
                }
            }
        });

        // Other dialogs take Escape from a document-level stack (useEscapeToClose); while this one
        // is on top, it handles Escape first.
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape" && dialog.matches(":modal") && !document.querySelector("dialog[data-feedback-sheet]:modal, site-search dialog:modal")) {
                event.preventDefault();
                event.stopImmediatePropagation();
                dismiss();
            }
        };

        // Got it, the backdrop or the browser's own Escape. The event fires after the reopen above
        // has already shown it again, so that one is skipped.
        const onClose = () => {
            if (!dialog.open) {
                dismiss();
            }
        };

        const cleanup = () => {
            observer.disconnect();
            window.removeEventListener("keydown", onKeyDown, true);
            dialog.removeEventListener("close", onClose);
        };

        dialog.showModal();
        observer.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["open"] });
        window.addEventListener("keydown", onKeyDown, true);
        dialog.addEventListener("close", onClose);
        return cleanup;
    }, []);

    return (
        <dialog ref={dialogRef} className="modal" aria-labelledby="bq-new-look-title">
            <div className="modal-box max-w-md">
                <h2 id="bq-new-look-title" className="text-lg font-bold mt-0 mb-2">BibleQuiz.com has a new look</h2>
                <p className="mt-0">
                    We've reorganized the site around what you're trying to do, so it's simpler to find
                    things, especially on your phone. A few things moved:
                </p>
                <ul className="mt-2 mb-0 pl-5 list-disc space-y-1">
                    {page === "events"
                        ? <li><b>Event List:</b> you're on it. It's now called <b>Live &amp; upcoming events</b>.</li>
                        : <li><b>Event List:</b> now <b>Live &amp; upcoming events</b>.</li>}
                    <li><b>Registering:</b> tap <b>Register</b> on an event. Your church's registrations are under <b>My registrations</b> in your account menu.</li>
                    <li><b>Manage events:</b> in your account menu once you're signed in, or at the bottom of the home page.</li>
                    <li><b>Past results:</b> under <b>Past scores &amp; history</b>, by season, with Nationals records.</li>
                </ul>
                <div className="modal-action mt-4">
                    <form method="dialog">
                        <button type="submit" className="btn btn-primary">Got it</button>
                    </form>
                </div>
            </div>
            <form method="dialog" className="modal-backdrop">
                <button type="submit" aria-label="Close">close</button>
            </form>
        </dialog>
    );
}

import { useRef, useState } from "react";
import { useModalDialog } from "hooks/useModalDialog";
import { Person } from "types/services/PeopleService";
import PersonLookup, { type PersonLookupProps } from "./PersonLookup";

interface Props extends PersonLookupProps {

    /**
     * Title for the dialog.
     */
    title: string,

    /**
     * Selection handler when a person is selected.
     *
     * @param person Selected person. If this is null, it indicates the selection was cancelled.
     */
    onSelect: (person: Person | null) => void,
}

/**
 * Dialog that wraps the PersonLookup panel. Use the panel directly to search inside a dialog that's
 * already open (e.g. adding a quizzer).
 */
export default function PersonLookupDialog({
    title,
    onSelect,
    ...lookupProps }: Props) {

    const dialogRef = useRef<HTMLDialogElement>(null);
    const [isBusy, setIsBusy] = useState(false);

    // Promote to the browser's top layer so this dialog renders above Starlight's
    // header/sidebar and above any parent dialog that opened it. Escape closes
    // the dialog (disabled while loading/assigning/adding to match the buttons).
    useModalDialog(
        dialogRef,
        () => onSelect(null),
        isBusy);

    return (
        <dialog ref={dialogRef} className="modal">
            <div className="modal-box w-full max-w-3xl">
                <h3 className="font-bold text-lg">{title}</h3>
                <button
                    type="button"
                    className="btn btn-sm btn-circle btn-ghost absolute right-2 top-2"
                    onClick={() => {
                        onSelect(null);
                        dialogRef.current?.close();
                    }}
                >✕</button>
                <PersonLookup
                    {...lookupProps}
                    onSelect={onSelect}
                    lockOnSelect={true}
                    onStatusChange={busy => setIsBusy(busy)}
                    actions={(
                        <button
                            className="btn btn-warning mt-0"
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                                onSelect(null);
                                dialogRef.current?.close();
                            }}>
                            Close
                        </button>)} />
            </div>
        </dialog>
    );
}

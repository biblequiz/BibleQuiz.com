interface Props {
    pointValue: number;
    checked: boolean;
    setChecked: (checked: boolean) => void;
}

export default function NonQuotationCheckbox({ pointValue, checked, setChecked }: Props) {

    return (
        <label className="label text-wrap">
            <input
                type="checkbox"
                name={`no-quotations-${pointValue}`}
                className="checkbox checkbox-sm checkbox-info"
                checked={checked}
                onChange={e => setChecked(e.target.checked)}
            />
            <span className="text-sm">
                No quotations in {pointValue}-point questions (including substitute and overtime)
            </span>
        </label>);
}

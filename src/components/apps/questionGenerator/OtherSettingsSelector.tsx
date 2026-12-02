import { useEffect, useState } from "react";
import { DuplicateQuestionMode, QuestionPointValueRules, QuestionPositionRequirement, QuestionTypeFilter } from 'types/services/QuestionGeneratorService';
import NonQuotationCheckbox from './NonQuotationCheckbox';
import { PointValueOrdering, type PointValueCriteria } from './PointValueCountSelector';
import PointValueRulesSelector from './PointValueRulesSelector';

interface Props {
    criteria: OtherCriteria;
    regularQuestions: PointValueCriteria;
    substituteQuestions: PointValueCriteria;
    overtimeQuestions: PointValueCriteria;
    questionFilter: QuestionTypeFilter;
    setCriteria: (criteria: OtherCriteria) => void;
}

export interface OtherCriteria {
    duplicates: DuplicateQuestionMode;
    pointValueRules: Record<number, QuestionPointValueRules>;
    nonQuotationPointValues: number[];
}

/**
 * Number of regular questions of each point value, whether the order is random or set by hand.
 */
const getRegularCounts = (regularQuestions: PointValueCriteria): Record<number, number> => {
    const counts: Record<number, number> = { 10: 0, 20: 0, 30: 0 };

    switch (regularQuestions.type) {
        case PointValueOrdering.Manual:
            for (const pointValue of regularQuestions.manualOrder ?? []) {
                if (counts[pointValue] === undefined) {
                    throw new Error(`Unexpected point value: ${pointValue}`);
                }

                counts[pointValue]++;
            }
            break;
        case PointValueOrdering.Random:
            counts[10] = regularQuestions.counts[10] || 0;
            counts[20] = regularQuestions.counts[20] || 0;
            counts[30] = regularQuestions.counts[30] || 0;
            break;
        default:
            throw new Error(`Unexpected point value ordering: ${regularQuestions.type}`);
    }

    return counts;
};

export default function OtherSettingsSelector({
    criteria,
    regularQuestions,
    substituteQuestions,
    overtimeQuestions,
    questionFilter,
    setCriteria }: Props) {

    const [maxPerHalfMin10, setMaxPerHalfMin10] = useState<number>(5);
    const [maxPerHalfMin20, setMaxPerHalfMin20] = useState<number>(5);
    const [maxPerHalfMin30, setMaxPerHalfMin30] = useState<number>(5);

    const regularCounts = getRegularCounts(regularQuestions);

    useEffect(() => {
        // The minimum per half cannot exceed half of the total count (rounded down) as it
        // is impossible to have two halves with more than half the questions in each.
        setMaxPerHalfMin10(Math.floor(regularCounts[10] / 2));
        setMaxPerHalfMin20(Math.floor(regularCounts[20] / 2));
        setMaxPerHalfMin30(Math.floor(regularCounts[30] / 2));
    }, [regularQuestions]);

    const handleDuplicateModeChange = (event: React.ChangeEvent<HTMLInputElement>) => {

        const newValue = event.target.value as DuplicateQuestionMode;
        setCriteria({
            ...criteria,
            duplicates: newValue
        });
    };

    const isFirstRequired = (pointValue: number) => {
        return regularQuestions.counts[pointValue] > 0 &&
            criteria.pointValueRules[pointValue]?.First === QuestionPositionRequirement.Required;
    }

    const isLastRequired = (pointValue: number) => {
        return regularQuestions.counts[pointValue] > 0 &&
            criteria.pointValueRules[pointValue]?.Last === QuestionPositionRequirement.Required;
    }

    // The per-point-value choice only applies when the filter allows both kinds of questions.
    const showNonQuotation = questionFilter === QuestionTypeFilter.All;

    const getNonQuotation = (pointValue: number) => {
        return showNonQuotation
            ? criteria.nonQuotationPointValues.includes(pointValue)
            : undefined;
    }

    const setNonQuotation = (pointValue: number, nonQuotation: boolean) => {
        const others = criteria.nonQuotationPointValues.filter(p => p !== pointValue);
        setCriteria({
            ...criteria,
            nonQuotationPointValues: nonQuotation
                ? [...others, pointValue].sort((a, b) => a - b)
                : others
        });
    }

    // Each point value used by the regular, substitute or overtime questions gets a "No quotations" checkbox:
    // in its rules row when it has one, otherwise in the "Quotations" box. The generator draws all three kinds
    // of N-point questions from the same pool.
    const hasRulesRow = (pointValue: number) =>
        regularQuestions.type !== PointValueOrdering.Manual && regularCounts[pointValue] > 0;
    const usedPointValues = [10, 20, 30].filter(p =>
        regularCounts[p] > 0 ||
        (substituteQuestions.counts[p] ?? 0) > 0 ||
        (overtimeQuestions.counts[p] ?? 0) > 0);
    const otherPointValues = usedPointValues.filter(p => !hasRulesRow(p));

    // Drop ticks whose checkbox is hidden, so a hidden choice never applies or comes back ticked.
    const visibleNonQuotation = showNonQuotation
        ? criteria.nonQuotationPointValues.filter(p => usedPointValues.includes(p))
        : [];
    useEffect(() => {
        if (visibleNonQuotation.length !== criteria.nonQuotationPointValues.length) {
            setCriteria({ ...criteria, nonQuotationPointValues: visibleNonQuotation });
        }
    }, [visibleNonQuotation.join(","), criteria.nonQuotationPointValues.join(",")]);

    const setOtherRequirements = (
        rules: QuestionPointValueRules,
        allRules: Record<number, QuestionPointValueRules>,
        otherPointValue: number) => {

        const otherRules = allRules[otherPointValue];
        if (rules.First === QuestionPositionRequirement.Required &&
            otherRules?.First === QuestionPositionRequirement.Required) {
            otherRules.First = QuestionPositionRequirement.Allowed;
        }

        if (rules.Last === QuestionPositionRequirement.Required &&
            otherRules?.Last === QuestionPositionRequirement.Required) {
            otherRules.Last = QuestionPositionRequirement.Allowed;
        }
    }

    return (
        <fieldset className="fieldset bg-base-100 border-base-300 rounded-box border p-4 pt-0 mt-0 mb-0">
            <legend className="fieldset-legend">Other Settings</legend>
            <div className="w-full mb-0">
                <label className="label text-wrap">
                    <input
                        type="radio"
                        name="duplicate-question-mode"
                        className="radio radio-info"
                        value={DuplicateQuestionMode.NoDuplicates}
                        checked={criteria.duplicates === DuplicateQuestionMode.NoDuplicates}
                        onChange={handleDuplicateModeChange}
                    />
                    <span className="text-sm">
                        Use all questions before repeating any questions.
                    </span>
                </label>
            </div>
            <div className="w-full mt-0">
                <label className="label text-wrap">
                    <input
                        type="radio"
                        name="duplicate-question-mode"
                        className="radio radio-info"
                        value={DuplicateQuestionMode.AllowDuplicatesInOtherMatches}
                        checked={criteria.duplicates === DuplicateQuestionMode.AllowDuplicatesInOtherMatches}
                        onChange={handleDuplicateModeChange}
                    />
                    <span className="text-sm">
                        Allow questions to repeat in different matches.
                    </span>
                </label>
            </div>
            {regularQuestions.type !== PointValueOrdering.Manual && (
                <>
                    {hasRulesRow(10) && (
                        <PointValueRulesSelector
                            pointValue={10}
                            nonQuotation={getNonQuotation(10)}
                            setNonQuotation={c => setNonQuotation(10, c)}
                            maxPerHalfMin={maxPerHalfMin10}
                            rules={criteria.pointValueRules[10] || {}}
                            setRules={rules => {
                                const newRules = { ...criteria.pointValueRules, 10: rules };
                                setOtherRequirements(rules, newRules, 20);
                                setOtherRequirements(rules, newRules, 30);
                                setCriteria({ ...criteria, pointValueRules: newRules });
                            }}
                            disableFirstRequirement={isFirstRequired(20) || isFirstRequired(30)}
                            disableLastRequirement={isLastRequired(20) || isLastRequired(30)}
                        />)}
                    {hasRulesRow(20) && (
                        <PointValueRulesSelector
                            pointValue={20}
                            nonQuotation={getNonQuotation(20)}
                            setNonQuotation={c => setNonQuotation(20, c)}
                            maxPerHalfMin={maxPerHalfMin20}
                            rules={criteria.pointValueRules[20] || {}}
                            setRules={rules => {
                                const newRules = { ...criteria.pointValueRules, 20: rules };
                                setOtherRequirements(rules, newRules, 10);
                                setOtherRequirements(rules, newRules, 30);
                                setCriteria({ ...criteria, pointValueRules: newRules });
                            }}
                            disableFirstRequirement={isFirstRequired(10) || isFirstRequired(30)}
                            disableLastRequirement={isLastRequired(10) || isLastRequired(30)}
                        />)}
                    {hasRulesRow(30) && (
                        <PointValueRulesSelector
                            pointValue={30}
                            nonQuotation={getNonQuotation(30)}
                            setNonQuotation={c => setNonQuotation(30, c)}
                            maxPerHalfMin={maxPerHalfMin30}
                            rules={criteria.pointValueRules[30] || {}}
                            setRules={rules => {
                                const newRules = { ...criteria.pointValueRules, 30: rules };
                                setOtherRequirements(rules, newRules, 10);
                                setOtherRequirements(rules, newRules, 20);
                                setCriteria({ ...criteria, pointValueRules: newRules });
                            }}
                            disableFirstRequirement={isFirstRequired(10) || isFirstRequired(20)}
                            disableLastRequirement={isLastRequired(10) || isLastRequired(20)}
                        />)}
                </>)}
            {showNonQuotation && otherPointValues.length > 0 && (
                <div className="bg-base-100 border-base-300 rounded-box border p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <span className="label-text font-medium md:col-span-3">Quotations</span>
                    {otherPointValues.map(pointValue => (
                        <NonQuotationCheckbox
                            key={`no-quotations-${pointValue}`}
                            pointValue={pointValue}
                            checked={criteria.nonQuotationPointValues.includes(pointValue)}
                            setChecked={c => setNonQuotation(pointValue, c)}
                        />))}
                </div>)}
        </fieldset>);
}
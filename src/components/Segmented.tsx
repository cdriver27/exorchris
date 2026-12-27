import { motion, useReducedMotion } from "framer-motion";
import { spring } from "../motion";

type Option<T extends string> = { value: T; label: string };

type SegmentedProps<T extends string> = {
  id: string;
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
};

export function Segmented<T extends string>({ id, label, value, options, onChange }: SegmentedProps<T>) {
  const reduce = useReducedMotion();
  return (
    <div className="segment" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            className={active ? "segment-btn on" : "segment-btn"}
            onClick={() => onChange(option.value)}
          >
            {active ? (
              <motion.span
                layoutId={id}
                className="segment-pill"
                transition={reduce ? { duration: 0.01 } : spring}
              />
            ) : null}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

import { Input } from "@/components/ui/input";
import { FilterField } from "./filter-field";

export function FilterSearchField({
  id,
  name,
  label,
  defaultValue,
  placeholder,
  hint,
  hintId,
  maxLength = 120,
  className,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
  hintId?: string;
  maxLength?: number;
  className?: string;
}) {
  return (
    <FilterField id={id} label={label} hint={hint} hintId={hintId} className={className}>
      <Input
        id={id}
        name={name}
        type="search"
        defaultValue={defaultValue}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-describedby={hint ? hintId : undefined}
        className="h-10"
      />
    </FilterField>
  );
}

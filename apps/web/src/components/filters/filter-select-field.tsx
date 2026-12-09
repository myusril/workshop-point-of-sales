import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FilterField } from "./filter-field";

export type FilterSelectOption = { value: string; label: string };

export function FilterSelectField({
  id,
  name,
  label,
  defaultValue,
  placeholder,
  options,
  className,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  options: FilterSelectOption[];
  className?: string;
}) {
  return (
    <FilterField id={id} label={label} className={className}>
      <Select name={name} defaultValue={defaultValue}>
        <SelectTrigger id={id} className="h-10 w-full data-[size=default]:h-10">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterField>
  );
}

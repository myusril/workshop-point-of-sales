import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";

export function FilterCheckboxField({
  id,
  name,
  label,
  fieldLabel,
  value = "true",
  defaultChecked,
  className,
}: {
  id: string;
  name: string;
  label: string;
  fieldLabel: string;
  value?: string;
  defaultChecked?: boolean;
  className?: string;
}) {
  const groupId = `${id}-group`;
  return (
    <div
      role="group"
      aria-labelledby={groupId}
      data-slot="filter-field"
      className={cn("min-w-0 space-y-1.5", className)}
    >
      <span id={groupId} className="text-sm leading-none font-medium">
        {fieldLabel}
      </span>
      <div data-slot="filter-checkbox-control" className="flex h-10 min-w-0 items-center">
        <label
          htmlFor={id}
          className="flex min-w-0 cursor-pointer items-center gap-2 text-sm font-normal select-none"
        >
          <Checkbox id={id} name={name} value={value} defaultChecked={defaultChecked} />
          <span className="min-w-0">{label}</span>
        </label>
      </div>
    </div>
  );
}

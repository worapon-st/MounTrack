import { Calendar, CircleCheck, Hash, Link, ListChecks, SquareCheck, Type, type LucideIcon } from "lucide-react";
import type { FieldType } from "@/api";

export const fieldTypes: Record<FieldType, { label: string; icon: LucideIcon }> = {
  text: { label: "Text", icon: Type },
  number: { label: "Number", icon: Hash },
  select: { label: "One option", icon: CircleCheck },
  multiSelect: { label: "Several options", icon: ListChecks },
  date: { label: "Date", icon: Calendar },
  checkbox: { label: "Checkbox", icon: SquareCheck },
  url: { label: "Web address", icon: Link },
};

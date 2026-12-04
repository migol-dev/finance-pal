import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/buttonVariants";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  // Durante las pruebas, forzamos una fecha 'today' determinista para evitar
  // flakiness en snapshots dependientes de la fecha/hora del sistema.
  const forcedToday = typeof process !== "undefined" && process.env.NODE_ENV === "test"
    ? new Date("2026-05-07T12:00:00Z")
    : undefined;

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      {...(forcedToday ? { today: forcedToday } : {})}
      className={cn("p-3 pointer-events-auto", className)}
      classNames={{
        months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
        month: "space-y-4 w-full",
        month_caption: "flex justify-center pt-1 relative items-center text-foreground",
        caption_label: "text-sm font-semibold text-foreground",
        nav: "space-x-1 flex items-center",
        button_previous: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-background p-0 opacity-100 text-foreground border-border hover:bg-accent hover:text-accent-foreground absolute left-1",
        ),
        button_next: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-background p-0 opacity-100 text-foreground border-border hover:bg-accent hover:text-accent-foreground absolute right-1",
        ),
        month_grid: "w-full border-collapse space-y-1",
        weekdays: "grid grid-cols-7 w-full",
        weekday: "text-muted-foreground rounded-md w-full font-normal text-[0.8rem]",
        week: "grid grid-cols-7 w-full mt-2",
        day: cn(
          "h-9 w-full text-center text-sm p-0 relative flex items-center justify-center",
          // Range continuity uses semantic primary token, no hardcoded colors
          "[&:has([aria-selected].day-range-middle)]:bg-primary/20",
          "[&:has([aria-selected].day-range-start)]:bg-primary/20 [&:has([aria-selected].day-range-start)]:rounded-l-md",
          "[&:has([aria-selected].day-range-end)]:bg-primary/20 [&:has([aria-selected].day-range-end)]:rounded-r-md",
          "[&:has([aria-selected].day-outside)]:bg-accent/20",
          "first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md",
          "focus-within:relative focus-within:z-20",
        ),
        day_button: cn(
          buttonVariants({ variant: "ghost" }),
          "h-9 w-9 p-0 font-normal text-foreground/80 hover:bg-accent hover:text-accent-foreground aria-selected:opacity-100 flex items-center justify-center",
        ),
        range_end: "day-range-end",
        range_start: "day-range-start",
        selected:
          "bg-primary text-primary-foreground font-semibold hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground rounded-md",
        today: "bg-accent/20 text-foreground font-bold ring-1 ring-accent/60 rounded-md",
        outside:
          "day-outside text-muted-foreground opacity-50 aria-selected:bg-accent/20 aria-selected:text-muted-foreground aria-selected:opacity-40",
        disabled: "text-muted-foreground opacity-40",
        range_middle:
          "aria-selected:bg-primary/20 aria-selected:text-primary aria-selected:font-semibold aria-selected:rounded-none hover:aria-selected:bg-primary/30",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: iconClassName, ...chevronProps }) =>
          orientation === "left" ? (
            <ChevronLeft className={cn("h-4 w-4", iconClassName)} {...chevronProps} />
          ) : (
            <ChevronRight className={cn("h-4 w-4", iconClassName)} {...chevronProps} />
          ),
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };

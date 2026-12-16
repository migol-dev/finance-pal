import { ReactNode, memo } from "react";
import { PageHeader } from "./PageHeader";

/**
 * Adaptador temporal compatible: las vistas heredadas siguen usando `title`,
 * `subtitle` y `action` mientras migran a `PageHeader`.
 */
export const Header = memo(function Header({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      actions={action}
      className="px-4 sm:px-5 lg:px-6"
    />
  );
});

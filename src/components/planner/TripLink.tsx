import type { TripLink as TripLinkData } from "~/lib/affiliate";

export function TripLink({
  link,
  label,
  describedBy,
  days,
  country,
  placement,
  className,
}: {
  link: TripLinkData;
  label: string;
  describedBy?: string;
  days: number;
  country: string;
  placement: "hero" | "row";
  className: string;
}) {
  return (
    <a
      href={link.href}
      target="_blank"
      rel="sponsored nofollow noopener"
      aria-describedby={describedBy}
      data-track="affiliate_click"
      data-track-partner={link.partner}
      data-track-kind={link.kind}
      data-track-country={country}
      data-track-days={days}
      data-track-placement={placement}
      className={className}
    >
      {label}
    </a>
  );
}

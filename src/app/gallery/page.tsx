import { pageMetadata } from "@/config/seo";
import { getImageAvailability } from "@/data/image-availability";
import { galleryImages } from "@/data/images";
import { GalleryView } from "@/components/sections/GalleryView";
import { Section } from "@/components/ui/Section";

export const metadata = pageMetadata(
  "Event Gallery | Shadi Sutra",
  "Browse photos of weddings, birthdays and functions styled by Shadi Sutra.",
  "/gallery"
);

export default function GalleryPage() {
  const availableImages = getImageAvailability();
  const visibleImages = galleryImages.filter(
    (image) => availableImages[image.imageSlot]
  );

  return (
    <div className="page-shell">
      <Section
        tone="soft"
        className="px-5 pb-6 pt-24 sm:px-8 sm:pb-8 sm:pt-28 lg:px-10"
        aria-labelledby="gallery-heading"
      >
        <div className="mx-auto max-w-7xl">
          <h1
            id="gallery-heading"
            className="break-words text-[clamp(1.875rem,4vw,3rem)] font-semibold leading-[1.1] tracking-[-0.03em]"
          >
            <span className="lime-highlight">Our Work</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
            A look at celebrations we have styled. Filter by event type.
          </p>
        </div>
      </Section>

      <Section tone="white" className="px-5 pb-12 pt-6 sm:px-8 sm:pt-8 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <GalleryView
            initialImages={visibleImages}
            availableImages={availableImages}
          />
        </div>
      </Section>
    </div>
  );
}

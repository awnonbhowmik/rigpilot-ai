import { photoLicenseUrl, type ReviewedPhoto } from "@/lib/hardware/images";

export function PhotoCredit({ photo }: { photo: ReviewedPhoto }) {
  const license = photoLicenseUrl(photo.license);
  return (
    <>
      {photo.origin === "manufacturer-render"
        ? "Render by "
        : photo.origin === "owner-provided"
          ? "Image by "
          : "Photograph by "}
      {photo.credit} ·{" "}
      {license ? <a href={license}>{photo.license}</a> : photo.license} ·{" "}
      <a href={photo.source}>{photo.sourceTitle ?? "Image source"}</a>
      {" · "}
      {photo.adaptation ?? "Resized and encoded as WebP"}
    </>
  );
}

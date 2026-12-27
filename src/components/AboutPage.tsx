import { useEffect } from "react";

export function AboutPage() {
  useEffect(() => {
    document.title = "About · Exorchris";
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

  return (
    <div className="wrap about-book">
      <div className="about-rule" aria-hidden="true" />
      <h1 className="about-book-title">Exorchris</h1>
      <p>
        Every October since 2023, I watch a horror movie every night of the month and score it out
        of 10. This is my running archive of all 31 nights each year—from all-time favorites to the
        ones that should have stayed buried.
      </p>
      <p className="about-signoff">Curated &amp; rated by Chris Driver.</p>
    </div>
  );
}

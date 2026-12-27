import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { Movie } from "../../shared/types";
import { spring } from "../motion";

type PosterProps = {
  movie: Pick<Movie, "title" | "posterUrl">;
  layoutId?: string;
  className?: string;
};

export function Poster({ movie, layoutId, className }: PosterProps) {
  const [failed, setFailed] = useState(!movie.posterUrl);
  const reduce = useReducedMotion();
  const showImage = Boolean(movie.posterUrl) && !failed;

  return (
    <motion.div
      layoutId={layoutId}
      className={className ? `frame ${className}` : "frame"}
      transition={reduce ? { duration: 0.01 } : spring}
    >
      {showImage ? (
        <img
          src={movie.posterUrl ?? ""}
          alt=""
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="fallback">
          <strong>{movie.title}</strong>
          <span>No still</span>
        </div>
      )}
    </motion.div>
  );
}

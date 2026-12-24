import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { usePublicContent } from "@/hooks/use-public-content";

function validHttpUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export function Portfolio() {
  const [activeFilter, setActiveFilter] = useState("All");
  const liveContent = usePublicContent("projects");

  const projects =
    liveContent.status === "ready"
      ? liveContent.items.map((project) => ({
          ...project,
          image: project.thumbnailUrl ?? "",
          tech: project.technologies.join(", "),
          liveUrl: validHttpUrl(project.liveUrl),
          sourceUrl: validHttpUrl(project.sourceUrl),
        }))
      : [];

  const projectCategories = [
    "All",
    ...new Set(projects.map((project) => project.category)),
  ];
  const filteredProjects =
    activeFilter === "All"
      ? projects
      : projects.filter((project) => project.category === activeFilter);

  return (
    <section id="portfolio" className="py-24 lg:py-32 px-6 relative z-10">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-16">
          <motion.div
            initial={{ y: 30, opacity: 0 }}
            whileInView={{ y: 0, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          >
            <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">Selected Work</h3>
            <h2 className="text-4xl md:text-5xl font-black tracking-tighter">Featured Projects</h2>
          </motion.div>

          <motion.div 
            initial={{ y: 30, opacity: 0 }}
            whileInView={{ y: 0, opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap gap-2"
          >
            {projectCategories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveFilter(cat)}
                className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
                  activeFilter === cat 
                    ? "bg-primary text-primary-foreground shadow-md shadow-[rgba(241,90,36,0.15)] hover:bg-[#C9471C]" 
                    : "glass-card hover:bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat}
              </button>
            ))}
          </motion.div>
        </div>

        <motion.div layout className="grid md:grid-cols-2 gap-8 lg:gap-12">
          <AnimatePresence mode="popLayout">
            {filteredProjects.map((project) => (
              <motion.div
                layout
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                key={project.id}
                className="flex flex-col group"
                data-testid={`card-portfolio-${project.id}`}
              >
                <div className="rounded-[2rem] aspect-[16/10] glass-card p-2 relative overflow-hidden mb-6">
                  <div className="w-full h-full rounded-[1.5rem] overflow-hidden relative">
                    {project.image ? (
                      project.liveUrl ? (
                        <a
                          aria-label={`Open ${project.title} live project`}
                          href={project.liveUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          <img
                            src={project.image}
                            alt={project.thumbnailAlt}
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                        </a>
                      ) : (
                        <img
                          src={project.image}
                          alt={project.thumbnailAlt}
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      )
                    ) : (
                      <div
                        aria-label="Project image unavailable"
                        className="w-full h-full bg-muted"
                        role="img"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                    
                    {project.tech && (
                      <div className="absolute top-4 right-4 px-4 py-2 bg-background/80 backdrop-blur-md rounded-full text-xs font-semibold shadow-sm border border-white/10">
                        {project.tech}
                      </div>
                    )}

                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-20 h-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center translate-y-8 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-500 shadow-xl">
                        <ArrowUpRight className="w-8 h-8" />
                      </div>
                    </div>
                  </div>
                </div>
                
                <div>
                  <div className="text-sm font-bold text-primary uppercase tracking-wider mb-2">
                    {project.category}
                  </div>
                  <h3 className="text-3xl font-bold tracking-tight group-hover:text-primary transition-colors">
                    {project.title}
                  </h3>
                  {project.sourceUrl && (
                    <a
                      className="mt-4 inline-flex text-sm font-medium text-primary hover:underline"
                      href={project.sourceUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      View source
                    </a>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
        {filteredProjects.length === 0 && liveContent.status === "ready" && (
          <div className="glass-card rounded-3xl p-10 text-center text-muted-foreground">
            Published projects will appear here soon.
          </div>
        )}
        {liveContent.status === "loading" && (
          <p aria-live="polite" className="sr-only">
            Loading published projects.
          </p>
        )}
        {liveContent.status === "error" && (
          <div className="mt-6 text-center" role="alert">
            <p className="text-sm text-muted-foreground">
              Live projects are temporarily unavailable.
            </p>
            <button
              className="mt-4 rounded-full bg-primary px-5 py-2 text-primary-foreground"
              onClick={liveContent.retry}
              type="button"
            >
              Retry
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
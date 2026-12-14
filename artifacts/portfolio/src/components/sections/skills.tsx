import { motion, useInView } from "framer-motion";
import { useRef } from "react";
import { usePublicContent } from "@/hooks/use-public-content";

function ProgressBar({
  label,
  level,
  delay = 0,
}: {
  label: string;
  level: number;
  delay?: number;
}) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: "-50px" });

  return (
    <div className="mb-6 last:mb-0" ref={ref}>
      <div className="flex justify-between text-sm font-medium mb-3">
        <span>{label}</span>
        <span className="text-muted-foreground">{level}%</span>
      </div>
      <div className="h-3 bg-muted rounded-full overflow-hidden relative">
        <motion.div
          initial={{ width: 0 }}
          animate={isInView ? { width: `${level}%` } : { width: 0 }}
          transition={{ duration: 1.5, delay, ease: [0.16, 1, 0.3, 1] }}
          className="h-full bg-primary rounded-full relative overflow-hidden"
        >
          {/* Shimmer effect */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full animate-[shimmer_2s_infinite]" />
        </motion.div>
      </div>
    </div>
  );
}

export function Skills() {
  const liveContent = usePublicContent("skills");
  const fallbackSkills = [
    { id: "react", name: "React / Next.js", category: "Core Technologies", level: 90 },
    { id: "javascript", name: "JavaScript / ES6+", category: "Core Technologies", level: 85 },
    { id: "tailwind", name: "Tailwind CSS", category: "Core Technologies", level: 95 },
    { id: "html-css", name: "HTML5 / CSS3", category: "Core Technologies", level: 98 },
    { id: "wordpress", name: "WordPress & Elementor", category: "Tools & Platforms", level: 90 },
    { id: "figma", name: "Figma (UI/UX)", category: "Tools & Platforms", level: 85 },
    { id: "git", name: "Git & Version Control", category: "Tools & Platforms", level: 80 },
    { id: "performance", name: "Performance Optimization", category: "Tools & Platforms", level: 88 },
  ];
  const skills = liveContent.status === "ready" ? liveContent.items : fallbackSkills;
  const skillsByCategory = skills.reduce<Record<string, (typeof skills)[number][]>>(
    (groups, skill) => {
      (groups[skill.category] ??= []).push(skill);
      return groups;
    },
    {},
  );

  return (
    <section id="skills" className="py-24 lg:py-32 px-6 relative z-10">
      <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-16 items-center">
        
        {/* Left Col */}
        <motion.div 
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">Expertise</h3>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter mb-6">Technical Proficiency</h2>
          <p className="text-lg font-light text-muted-foreground mb-10">
            I build digital products that are fast, accessible, and highly maintainable. My stack is focused on modern JavaScript and React ecosystems, paired with an eye for exceptional UI/UX.
          </p>
          
          <div className="flex flex-wrap gap-3">
            {skills.length > 0 ? skills.map((skill) => (
              <span 
                key={skill.id}
                className="px-5 py-2.5 rounded-full border border-border glass-card hover:border-primary hover:text-primary transition-all text-sm font-medium shadow-sm"
              >
                {"imageUrl" in skill &&
                  typeof skill.imageUrl === "string" &&
                  skill.imageUrl && (
                  <img
                    alt=""
                    className="mr-2 inline-block h-5 w-5 rounded-full object-cover"
                    src={skill.imageUrl}
                  />
                )}
                {skill.name}
              </span>
            )) : (
              <p className="text-muted-foreground">Skills will appear here soon.</p>
            )}
          </div>
        </motion.div>

        {/* Right Col */}
        <div className="lg:col-span-7 flex flex-col gap-8">
          {Object.entries(skillsByCategory).map(([category, categorySkills], groupIndex) => (
            <motion.div
              key={category}
              initial={{ x: 30, opacity: 0 }}
              whileInView={{ x: 0, opacity: 1 }}
              viewport={{ once: true }}
              transition={{
                duration: 0.8,
                delay: 0.2 + groupIndex * 0.15,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="glass-card p-8 md:p-10 rounded-3xl"
            >
              <h3 className="text-xl font-bold mb-8 flex items-center gap-3">
                <span
                  className={`w-2 h-2 rounded-full ${
                    groupIndex % 2 === 0 ? "bg-accent" : "bg-primary"
                  }`}
                />
                {category}
              </h3>
              {categorySkills.map((skill, index) => (
                <ProgressBar
                  key={skill.id}
                  label={skill.name}
                  level={skill.level}
                  delay={0.3 + index * 0.1}
                />
              ))}
            </motion.div>
          ))}
          {skills.length === 0 && liveContent.status === "ready" && (
            <div className="glass-card p-8 md:p-10 rounded-3xl text-muted-foreground">
              Active skills will appear here soon.
            </div>
          )}
        </div>

      </div>
      {liveContent.status === "loading" && (
        <p aria-live="polite" className="sr-only">
          Loading active skills.
        </p>
      )}
      {liveContent.status === "error" && (
        <p className="mt-6 text-center text-sm text-muted-foreground" role="status">
          Live skills are temporarily unavailable; showing the existing proficiency highlights.
        </p>
      )}
    </section>
  );
}
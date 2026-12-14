import { motion } from "framer-motion";
import useEmblaCarousel from "embla-carousel-react";
import { useCallback } from "react";
import { Quote, Star, ChevronLeft, ChevronRight } from "lucide-react";

const testimonials = [
  {
    quote: "Rahul completely transformed our digital presence. The new website is not only stunning but incredibly fast. Our conversion rates have improved by 40% since the redesign.",
    name: "Sarah Jenkins",
    role: "CEO, NexaCorp",
    initials: "SJ"
  },
  {
    quote: "Working with Rahul was a seamless experience. He understood our vision perfectly and delivered a high-end, responsive site that our members love using.",
    name: "Marcus Chen",
    role: "Founder, Elevate Fitness",
    initials: "MC"
  },
  {
    quote: "The attention to detail and technical expertise Rahul brought to our project was exceptional. He delivered ahead of schedule and the code quality is top-notch.",
    name: "Elena Rodriguez",
    role: "Marketing Director, Horizon Estate",
    initials: "ER"
  },
  {
    quote: "We needed a website that captured the ambiance of our restaurant. Rahul delivered exactly that, along with a custom reservation system that has streamlined our operations.",
    name: "David Thompson",
    role: "Owner, The Rustic Spoon",
    initials: "DT"
  }
];

export function Testimonials() {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start" });

  const scrollPrev = useCallback(() => {
    if (emblaApi) emblaApi.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    if (emblaApi) emblaApi.scrollNext();
  }, [emblaApi]);

  return (
    <section id="testimonials" className="py-24 lg:py-32 px-6 relative z-10 bg-muted/30">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">Client Feedback</h3>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter">Hear from those who've trusted me</h2>
        </motion.div>

        <div className="relative pt-[10px] pb-[10px] pl-[0px] pr-[0px] mt-[0px] mb-[0px]">
          <div className="overflow-hidden" ref={emblaRef}>
            <div className="flex md:gap-8 pl-[0px] pr-[0px] pt-[30px] pb-[30px] gap-[32px]">
              {testimonials.map((t, idx) => (
                <div key={idx} className="flex-[0_0_100%] md:flex-[0_0_calc(50%-1rem)] min-w-0 pl-[10px] pr-[10px]">
                  <div className="glass-card p-8 md:p-10 rounded-[2rem] h-full flex flex-col group hover:border-primary/30 transition-colors relative ml-[15px] mr-[15px] mt-[0px] mb-[0px] pl-[40px] pr-[90px]">
                    <Quote className="absolute top-8 right-8 w-16 h-16 text-primary/10 group-hover:text-primary/20 transition-colors rotate-180" />
                    
                    <div className="flex gap-1 mb-6">
                      {[1, 2, 3, 4, 5].map(star => (
                        <Star key={star} className="w-5 h-5 fill-primary text-primary" />
                      ))}
                    </div>
                    
                    <p className="text-lg md:text-xl font-light leading-relaxed mb-10 flex-grow relative z-10">
                      "{t.quote}"
                    </p>
                    
                    <div className="flex items-center gap-4 mt-auto">
                      <div className="w-12 h-12 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-lg">
                        {t.initials}
                      </div>
                      <div>
                        <div className="font-bold">{t.name}</div>
                        <div className="text-sm text-muted-foreground">{t.role}</div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 mt-[20px]">
            <button 
              onClick={scrollPrev}
              className="w-12 h-12 rounded-full border border-border glass-card flex items-center justify-center hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all"
              aria-label="Previous testimonial"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button 
              onClick={scrollNext}
              className="w-12 h-12 rounded-full border border-border glass-card flex items-center justify-center hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all"
              aria-label="Next testimonial"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
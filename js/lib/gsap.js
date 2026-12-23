// GSAP се зарежда локално с обикновени <script defer> в index.html (преди модулите) и тук се подава на останалия код.
const { gsap, ScrollTrigger } = window;

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

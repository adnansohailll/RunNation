import { IconUsers } from "./icons.jsx";
import ComingSoon from "./ComingSoon.jsx";

export default function Instructors() {
  return (
    <ComingSoon
      title="Instructors"
      accent="blue"
      icon={<IconUsers />}
      headline="Find a coach."
      highlight="Chase that PR."
      note="Warming up"
      text="Whether you’re chasing your first 5K or a marathon PR, you’ll soon be able to find someone to help you get there."
      features={[
        "Find coaches and instructors near you",
        "Compare specialties, from beginners to racers",
        "Get in touch directly",
      ]}
    />
  );
}

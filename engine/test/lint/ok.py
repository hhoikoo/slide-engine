from manim import Scene


class Ok(Scene):
    def construct(self):
        self.add(axes)
        self.play(draw(curve), run_time=1.2)
        self.play(fade_in(label))

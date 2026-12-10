from manim import Scene


class Marked(Scene):
    def construct(self):
        a = make()
        self.play(draw(a))
        self.add(b)  # lint: ok
        self.play(*fade_out(a))  # lint: ok

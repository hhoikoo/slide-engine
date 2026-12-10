from manim import Scene


class Pop(Scene):
    def construct(self):
        a = make()
        self.play(a.fade_in(), run_time=0.8)
        self.add(point)
        self.play(sweep, run_time=3.0)
        self.play(sweep, run_time=2.4)  # lint: long
        self.play(*fade_out(a))

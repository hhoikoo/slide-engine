from manim import Scene, ValueTracker


class Fine(Scene):
    def construct(self):
        curve = make_curve()
        dot = make_dot()
        self.add(curve)
        self.play(draw(curve))
        t = ValueTracker(0)
        self.add(t)
        m, a = S.redraw_fade(lambda: ring())
        self.add(m)
        self.play(a)
        self.add(dot)  # lint: ok
        self.play(*fade_out(dot))

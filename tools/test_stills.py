import unittest

from PIL import Image

import stills


class PaintedCube(unittest.TestCase):
    def test_finishes_keep_the_engraved_silhouette(self):
        with Image.open(stills.PUBLIC / 'assets/gold-cube.webp') as image:
            mask = image.getchannel('A').tobytes()
        colors = set()
        for scene in (*stills.SCENES, 'diagram'):
            with self.subTest(scene=scene), Image.open(stills.CUBES / f'{scene}.webp') as cube:
                self.assertEqual(cube.size, (384, 384))
                self.assertEqual(cube.getchannel('A').tobytes(), mask)
                colors.add(cube.getpixel((85, 140))[:3])
        self.assertEqual(len(colors), len(stills.SCENES) + 1)

    def test_offline_material_is_self_contained(self):
        tour = (stills.PUBLIC / 'tour/index.html').read_text()
        viewer = tour.split('const viewer=(()=>{', 1)[1].split('return viewer;', 1)[0]
        self.assertNotIn('import ', viewer)
        self.assertIn('class PaintedCube', viewer)
        self.assertIn('const sceneLight', viewer)

    def test_each_scene_has_original_lighting(self):
        for scene in stills.SCENES:
            self.assertIn(f'"{scene}":', (stills.PUBLIC / 'cube-light.js').read_text())
        for page in ('docs', 'results/replicate'):
            html = (stills.PUBLIC / page / 'index.html').read_text()
            self.assertIn('/assets/cubes/diagram.webp', html)

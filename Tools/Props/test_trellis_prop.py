from io import BytesIO
import unittest
from unittest.mock import Mock
from PIL import Image
from trellis_prop import prepare, run


class OfflineAdapterTest(unittest.TestCase):
    def test_cutouts(self):
        for alpha in (0, 204, 255):
            p = BytesIO()
            Image.new("RGBA",(64,32),(255,0,0,alpha)).save(p,"PNG")
            with self.assertRaises(ValueError):
                prepare(p)
        cutout = Image.new("RGBA",(64,32))
        cutout.paste((255,0,0,255),(31,0,63,10))
        p = BytesIO()
        cutout.save(p,"PNG")
        image = prepare(p)
        self.assertEqual(image.size,(518,518))
        self.assertEqual(image.getpixel((259,259)),(255,0,0))
        self.assertEqual(image.getpixel((0,0)),(0,0,0))

    def test_pipeline_api(self):
        for count in (1,3):
            pipeline, export = Mock(), Mock()
            pipeline.run.return_value = pipeline.run_multi_image.return_value = {
                "mesh":["geometry"],"gaussian":["color"]}
            run(pipeline, [None]*count, 2, "multidiffusion", .91, 512, False, export)
            options = dict(formats=["mesh","gaussian"], seed=2, preprocess_image=False)
            if count == 1:
                pipeline.run.assert_called_once_with(None, **options)
            else:
                pipeline.run_multi_image.assert_called_once_with([None]*count,mode="multidiffusion",**options)
            export.assert_called_once_with("color","geometry",simplify=.91,texture_size=512,fill_holes=False)


if __name__ == "__main__":
    unittest.main()

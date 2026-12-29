"""Negative controls for release package checks. No unpacking or running kit binaries."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from qualify import check_payload, digest


class Checksums(unittest.TestCase):
    def test_one_to_one(self):
        line=(digest(b'original')+'  sample\n').encode()
        valid={'sample':b'original','SHA256SUMS':line}
        self.assertEqual(check_payload(valid),1)
        for broken in [dict(valid,sample=b'changed'),dict(valid,extra=b'unlisted'),
                       dict(valid,SHA256SUMS=line+line),{'SHA256SUMS':line}]:
            with self.assertRaises(ValueError):
                check_payload(broken)


if __name__=='__main__':
    unittest.main()

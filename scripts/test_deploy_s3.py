"""Offline checks for create-only CDN release uploads."""

import importlib.util
import os
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch


class FakeClientError(Exception):
    def __init__(self, status):
        self.response = {'ResponseMetadata': {'HTTPStatusCode': status}}


class FakeS3Client:
    def __init__(self, status=None):
        self.status = status
        self.calls = []

    def put_object(self, **request):
        self.calls.append({**request, 'Body': request['Body'].read()})
        if self.status is not None:
            raise FakeClientError(self.status)


def load_uploader():
    boto3 = types.ModuleType('boto3')
    boto3.Session = lambda: None
    botocore = types.ModuleType('botocore')
    exceptions = types.ModuleType('botocore.exceptions')
    exceptions.ClientError = FakeClientError
    botocore.exceptions = exceptions
    script = Path(__file__).with_name('deploy_s3.py')
    spec = importlib.util.spec_from_file_location('deploy_s3_under_test', script)
    module = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, {'boto3': boto3, 'botocore': botocore, 'botocore.exceptions': exceptions}):
        spec.loader.exec_module(module)
    return module


class DeployS3Test(unittest.TestCase):
    def setUp(self):
        self.uploader = load_uploader()
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.cwd = os.getcwd()
        os.chdir(self.temporary.name)
        self.addCleanup(os.chdir, self.cwd)
        Path('dist').mkdir()
        for name in (
            'amplitude-8.1.0.js',
            'amplitude-8.1.0-min.js',
            'amplitude-8.1.0.umd.js',
            'amplitude-8.1.0-min.umd.js',
            'amplitude-8.1.0-min.gz.js',
            'amplitude-8.1.0-min.umd.gz.js',
        ):
            Path('dist', name).write_bytes(name.encode())

    def run_release(self, client):
        with patch.object(self.uploader, 'Session', return_value=types.SimpleNamespace(client=lambda _: client)):
            with patch.dict(os.environ, {'S3_BUCKET_NAME': 'test-release-bucket'}):
                with patch.object(sys, 'argv', ['deploy_s3.py', '--version', '8.1.0']):
                    return self.uploader.main()

    def test_all_six_artifacts_use_create_only_put_without_acl_or_read(self):
        client = FakeS3Client()
        self.assertEqual(self.run_release(client), 0)
        self.assertEqual(len(client.calls), 6)
        for request in client.calls:
            self.assertEqual(request['Bucket'], 'test-release-bucket')
            self.assertTrue(request['Key'].startswith('libs/amplitude-8.1.0'))
            self.assertEqual(request['IfNoneMatch'], '*')
            self.assertNotIn('ACL', request)
            self.assertEqual(request['ContentType'], 'application/javascript')
            self.assertEqual(request['CacheControl'], 'max-age=31536000')
            self.assertEqual(request['Body'], request['Key'].removeprefix('libs/').encode())
        self.assertEqual([request.get('ContentEncoding') for request in client.calls],
                         [None, None, None, None, 'gzip', 'gzip'])

    def test_existing_key_aborts_release(self):
        client = FakeS3Client(status=412)
        with self.assertRaisesRegex(SystemExit, 'already exists'):
            self.run_release(client)
        self.assertEqual(len(client.calls), 1)

    def test_access_denied_is_not_treated_as_existing_key(self):
        client = FakeS3Client(status=403)
        with self.assertRaises(FakeClientError):
            self.run_release(client)
        self.assertEqual(len(client.calls), 1)


if __name__ == '__main__':
    unittest.main()

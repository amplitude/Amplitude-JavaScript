# Script used by CI to upload snippets to S3

import argparse
import os
import sys
from boto3 import Session
from botocore.exceptions import ClientError

unzipped_args = {
    'ContentType': 'application/javascript',
    'CacheControl': 'max-age=31536000',
}
zipped_args = {
    'ContentType': 'application/javascript',
    'CacheControl': 'max-age=31536000',
    'ContentEncoding': 'gzip',
}

def upload(client, bucket, file, args):
    key = f'libs/{file}'
    try:
        with open(os.path.join('dist', file), 'rb') as body:
            client.put_object(
                Bucket=bucket,
                Key=key,
                Body=body,
                IfNoneMatch='*',
                **args,
            )
    except ClientError as error:
        if error.response.get('ResponseMetadata', {}).get('HTTPStatusCode') == 412:
            sys.exit(f'ERROR: {key} already exists. Release a new version instead.')
        raise

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--version', '-v', required=True,
                        help='Version to deploy')
    args = parser.parse_args()
    bucket = os.environ['S3_BUCKET_NAME']
    client = Session().client('s3')

    files = [
        f'amplitude-{args.version}.js',
        f'amplitude-{args.version}-min.js',
        f'amplitude-{args.version}.umd.js',
        f'amplitude-{args.version}-min.umd.js'
    ]
    for file in files:
        print(f'Uploading {file}')
        upload(client, bucket, file, unzipped_args)

    gz_files = [
        f'amplitude-{args.version}-min.gz.js',
        f'amplitude-{args.version}-min.umd.gz.js'
    ]
    for file in gz_files:
        print(f'Uploading {file}')
        upload(client, bucket, file, zipped_args)

    print(f'Success: S3 upload completed. Example: https://cdn.amplitude.com/libs/amplitude-{args.version}.js')
    return 0

if __name__ == '__main__':
    sys.exit(main())

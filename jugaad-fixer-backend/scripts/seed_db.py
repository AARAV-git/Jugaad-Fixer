"""Load appliance records into DynamoDB and copy manuals to S3. Run once after `sam deploy`.

  python scripts/seed_db.py --stack jugaad-fixer          (reads table/bucket names from the stack outputs)
  python scripts/seed_db.py --table T --bucket B           (explicit names)
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import boto3  # noqa: E402

from src import config  # noqa: E402
from src.db import appliances_repo  # noqa: E402


def stack_outputs(stack: str, region: str) -> dict:
    cf = boto3.client("cloudformation", region_name=region)
    outs = cf.describe_stacks(StackName=stack)["Stacks"][0]["Outputs"]
    return {o["OutputKey"]: o["OutputValue"] for o in outs}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--stack")
    p.add_argument("--table")
    p.add_argument("--bucket")
    p.add_argument("--region", default=config.AWS_REGION)
    a = p.parse_args()

    table, bucket = a.table, a.bucket
    if a.stack:
        outs = stack_outputs(a.stack, a.region)
        table, bucket = outs["AppliancesTableName"], outs["UploadsBucketName"]
    if not table:
        p.error("give --stack or --table")
    config.AWS_REGION, config.APPLIANCES_TABLE = a.region, table

    appliances = appliances_repo.load_seed_files()
    for ap in appliances:
        appliances_repo.put(ap)
        print(f"seeded {ap.model_number}: {ap.brand} {ap.display_model} ({ap.appliance_type})")

    if bucket:
        s3 = boto3.client("s3", region_name=a.region)
        for path in config.MANUALS_DIR.glob("*.md"):
            s3.upload_file(str(path), bucket, f"manuals/{path.name}")
            print(f"uploaded manual manuals/{path.name}")


if __name__ == "__main__":
    main()

from itertools import batched

from django.db import migrations, models

from directory.models import server_slug


def backfill_slugs(apps, schema_editor):
    servers = apps.get_model("directory", "Server").objects.using(schema_editor.connection.alias)
    for batch in batched(servers.only("pk", "name").order_by("pk").iterator(chunk_size=500), 500):
        for server in batch:
            server.slug = server_slug(server.name)
        servers.bulk_update(batch, ["slug"])


class Migration(migrations.Migration):
    dependencies = [("directory", "0002_discord_and_chart_metadata")]
    operations = [
        migrations.AddField(
            model_name="server",
            name="slug",
            field=models.SlugField(default="", editable=False, max_length=127),
            preserve_default=False,
        ),
        migrations.RunPython(backfill_slugs, migrations.RunPython.noop),
    ]

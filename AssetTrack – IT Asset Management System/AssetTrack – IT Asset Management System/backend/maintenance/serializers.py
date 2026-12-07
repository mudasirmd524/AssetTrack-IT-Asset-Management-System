from django.db import transaction
from rest_framework import serializers

from assets.models import Asset, AssetMaintenance


ACTIVE_STATUSES = ('open', 'in_progress')
ALLOWED_TRANSITIONS = {
    'open': {'open', 'in_progress'},
    'in_progress': {'in_progress', 'completed'},
    'completed': set(),
}


class AssetMaintenanceSerializer(serializers.ModelSerializer):
    asset_tag = serializers.CharField(source='asset.asset_tag', read_only=True)
    asset_name = serializers.CharField(source='asset.name', read_only=True)
    issue_title = serializers.CharField(max_length=150, trim_whitespace=True)
    description = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)
    vendor = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)
    notes = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)
    status = serializers.ChoiceField(choices=AssetMaintenance.STATUS_CHOICES, required=False)

    class Meta:
        model = AssetMaintenance
        fields = [
            'id', 'asset', 'asset_tag', 'asset_name', 'issue_title', 'description',
            'reported_date', 'status', 'vendor', 'cost', 'completed_date', 'notes',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'asset_tag', 'asset_name', 'created_at', 'updated_at']

    def get_fields(self):
        fields = super().get_fields()
        if self.instance is not None:
            fields['asset'].read_only = True
        return fields

    def validate_issue_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Issue title is required.')
        return value

    def validate_asset(self, asset):
        if not asset.is_active:
            raise serializers.ValidationError('Selected asset is inactive.')
        if asset.status != 'available':
            raise serializers.ValidationError('Selected asset is not available for maintenance.')
        if AssetMaintenance.objects.filter(asset=asset, status__in=ACTIVE_STATUSES).exists():
            raise serializers.ValidationError('This asset already has active maintenance.')
        return asset

    def validate_cost(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError('Maintenance cost cannot be negative.')
        return value

    def validate(self, attrs):
        if self.instance is None:
            requested_status = attrs.get('status', 'open')
            if requested_status != 'open':
                raise serializers.ValidationError({
                    'status': 'Maintenance records must be created with open status.'
                })
            if attrs.get('completed_date') is not None:
                raise serializers.ValidationError({
                    'completed_date': 'A completion date can only be set when maintenance is completed.'
                })
            return attrs

        current_status = self.instance.status
        if current_status == 'completed':
            raise serializers.ValidationError({
                'status': 'Completed maintenance records cannot be edited.'
            })

        requested_status = attrs.get('status', current_status)
        if requested_status not in ALLOWED_TRANSITIONS[current_status]:
            raise serializers.ValidationError({
                'status': f'Invalid maintenance status transition: {current_status} to {requested_status}.'
            })

        reported_date = attrs.get('reported_date', self.instance.reported_date)
        completed_date = attrs.get('completed_date', self.instance.completed_date)
        if requested_status == 'completed' and completed_date is None:
            raise serializers.ValidationError({
                'completed_date': 'A completed maintenance record requires a completed date.'
            })
        if completed_date is not None and completed_date < reported_date:
            raise serializers.ValidationError({
                'completed_date': 'Completed date cannot be before the reported date.'
            })
        if requested_status != 'completed' and completed_date is not None:
            raise serializers.ValidationError({
                'completed_date': 'A completion date can only be set when maintenance is completed.'
            })
        return attrs

    def create(self, validated_data):
        requested_asset = validated_data['asset']
        with transaction.atomic():
            asset = Asset.objects.select_for_update().get(pk=requested_asset.pk)
            if not asset.is_active:
                raise serializers.ValidationError({
                    'asset': 'Selected asset is inactive.'
                })
            if asset.status != 'available':
                raise serializers.ValidationError({
                    'asset': 'Selected asset is not available for maintenance.'
                })
            if AssetMaintenance.objects.filter(asset=asset, status__in=ACTIVE_STATUSES).exists():
                raise serializers.ValidationError({
                    'asset': 'This asset already has active maintenance.'
                })

            maintenance = AssetMaintenance.objects.create(
                **{**validated_data, 'asset': asset, 'status': 'open'}
            )
            asset.status = 'under_maintenance'
            asset.save(update_fields=['status', 'updated_at'])
            return maintenance

    def update(self, instance, validated_data):
        with transaction.atomic():
            maintenance = AssetMaintenance.objects.select_for_update().get(pk=instance.pk)
            asset = Asset.objects.select_for_update().get(pk=maintenance.asset_id)

            if maintenance.status == 'completed':
                raise serializers.ValidationError({
                    'status': 'Completed maintenance records cannot be edited.'
                })

            next_status = validated_data.get('status', maintenance.status)
            if next_status not in ALLOWED_TRANSITIONS[maintenance.status]:
                raise serializers.ValidationError({
                    'status': f'Invalid maintenance status transition: {maintenance.status} to {next_status}.'
                })

            reported_date = validated_data.get('reported_date', maintenance.reported_date)
            completed_date = validated_data.get('completed_date', maintenance.completed_date)
            if next_status == 'completed' and completed_date is None:
                raise serializers.ValidationError({
                    'completed_date': 'A completed maintenance record requires a completed date.'
                })
            if completed_date is not None and completed_date < reported_date:
                raise serializers.ValidationError({
                    'completed_date': 'Completed date cannot be before the reported date.'
                })
            if next_status != 'completed' and completed_date is not None:
                raise serializers.ValidationError({
                    'completed_date': 'A completion date can only be set when maintenance is completed.'
                })

            for field, value in validated_data.items():
                if field != 'asset':
                    setattr(maintenance, field, value)
            maintenance.status = next_status
            maintenance.save()

            if next_status == 'completed':
                asset.status = 'available'
                asset.save(update_fields=['status', 'updated_at'])
            return maintenance

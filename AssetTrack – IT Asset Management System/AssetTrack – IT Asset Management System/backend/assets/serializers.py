from django.db.models.functions import Lower, Trim
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers

from employees.models import Employee

from .models import Asset, AssetAllocation, AssetCategory


class AssetCategorySerializer(serializers.ModelSerializer):
    name = serializers.CharField(validators=[])
    code = serializers.CharField(validators=[])

    class Meta:
        model = AssetCategory
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_name(self, value):
        return self._validate_unique_text('name', value)

    def validate_code(self, value):
        return self._validate_unique_text('code', value)

    def _validate_unique_text(self, field_name, value):
        value = value.strip()
        queryset = AssetCategory.objects.annotate(
            _normalized=Lower(Trim(field_name))
        ).filter(_normalized=value.lower())
        if self.instance is not None:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError(
                f'A category with this {field_name} already exists, including inactive categories.'
            )
        return value


class AssetSerializer(serializers.ModelSerializer):
    asset_tag = serializers.CharField(read_only=True)
    name = serializers.CharField()
    serial_number = serializers.CharField(
        required=False,
        allow_null=True,
        allow_blank=True,
        validators=[]
    )

    class Meta:
        model = Asset
        fields = '__all__'
        read_only_fields = ['id', 'asset_tag', 'created_at', 'updated_at']

    def validate_name(self, value):
        return value.strip()

    def validate_serial_number(self, value):
        if value is None:
            return None
        value = value.strip()
        if not value:
            return None

        queryset = Asset.objects.filter(serial_number=value)
        if self.instance is not None:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError(
                'An asset with this serial number already exists, including inactive assets.'
            )
        return value

    def validate_purchase_cost(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError('Purchase cost cannot be negative.')
        return value

    def validate(self, attrs):
        category = attrs.get('category', getattr(self.instance, 'category', None))
        if category is not None and not category.is_active:
            raise serializers.ValidationError({
                'category': 'Selected category is inactive.'
            })

        purchase_date = attrs.get(
            'purchase_date', getattr(self.instance, 'purchase_date', None)
        )
        if purchase_date is not None and purchase_date > timezone.localdate():
            raise serializers.ValidationError({
                'purchase_date': 'Purchase date cannot be in the future.'
            })

        warranty_start = attrs.get(
            'warranty_start_date', getattr(self.instance, 'warranty_start_date', None)
        )
        warranty_end = attrs.get(
            'warranty_end_date', getattr(self.instance, 'warranty_end_date', None)
        )
        if warranty_start and warranty_end and warranty_end < warranty_start:
            raise serializers.ValidationError({
                'warranty_end_date': 'Warranty end date cannot be earlier than the start date.'
            })

        return attrs


class AssetAllocationSerializer(serializers.ModelSerializer):
    asset_tag = serializers.CharField(source='asset.asset_tag', read_only=True)
    asset_name = serializers.CharField(source='asset.name', read_only=True)
    employee_id = serializers.CharField(source='employee.employee_id', read_only=True)
    employee_name = serializers.SerializerMethodField()
    notes = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)

    class Meta:
        model = AssetAllocation
        fields = [
            'id', 'asset', 'asset_tag', 'asset_name', 'employee', 'employee_id',
            'employee_name', 'assigned_date', 'expected_return_date',
            'returned_date', 'status', 'notes', 'created_at', 'updated_at'
        ]
        read_only_fields = [
            'id', 'asset_tag', 'asset_name', 'employee_id', 'employee_name',
            'returned_date', 'status', 'created_at', 'updated_at'
        ]

    def get_employee_name(self, allocation):
        return f'{allocation.employee.first_name} {allocation.employee.last_name}'.strip()

    def validate_asset(self, asset):
        if not asset.is_active:
            raise serializers.ValidationError('Selected asset is inactive.')
        if asset.status != 'available':
            raise serializers.ValidationError('Selected asset is not available for allocation.')
        if AssetAllocation.objects.filter(asset=asset, status='allocated').exists():
            raise serializers.ValidationError('This asset already has an active allocation.')
        return asset

    def validate_employee(self, employee):
        if not employee.is_active:
            raise serializers.ValidationError('Selected employee is inactive.')
        return employee

    def validate(self, attrs):
        assigned_date = attrs.get('assigned_date', getattr(self.instance, 'assigned_date', None))
        expected_return_date = attrs.get(
            'expected_return_date', getattr(self.instance, 'expected_return_date', None)
        )
        if assigned_date and expected_return_date and expected_return_date < assigned_date:
            raise serializers.ValidationError({
                'expected_return_date': 'Expected return date cannot be earlier than assigned date.'
            })
        return attrs

    def create(self, validated_data):
        try:
            with transaction.atomic():
                asset = Asset.objects.select_for_update().get(pk=validated_data['asset'].pk)
                employee = Employee.objects.select_for_update().get(pk=validated_data['employee'].pk)

                if not asset.is_active:
                    raise serializers.ValidationError({'asset': 'Selected asset is inactive.'})
                if asset.status != 'available':
                    raise serializers.ValidationError({
                        'asset': 'Selected asset is not available for allocation.'
                    })
                if not employee.is_active:
                    raise serializers.ValidationError({'employee': 'Selected employee is inactive.'})
                if AssetAllocation.objects.filter(asset=asset, status='allocated').exists():
                    raise serializers.ValidationError({
                        'asset': 'This asset already has an active allocation.'
                    })

                allocation = AssetAllocation.objects.create(
                    asset=asset,
                    employee=employee,
                    assigned_date=validated_data['assigned_date'],
                    expected_return_date=validated_data.get('expected_return_date'),
                    notes=validated_data.get('notes', '').strip(),
                    status='allocated'
                )
                asset.status = 'allocated'
                asset.save(update_fields=['status', 'updated_at'])
                return allocation
        except IntegrityError as error:
            cause = error.__cause__
            constraint_name = getattr(getattr(cause, 'diag', None), 'constraint_name', None)
            if constraint_name == 'unique_active_allocation_per_asset':
                raise serializers.ValidationError({
                    'asset': 'This asset already has an active allocation.'
                }) from error
            raise


class AssetAllocationUpdateSerializer(AssetAllocationSerializer):
    class Meta:
        model = AssetAllocation
        fields = AssetAllocationSerializer.Meta.fields
        read_only_fields = [
            'id', 'asset', 'asset_tag', 'asset_name', 'employee',
            'employee_id', 'employee_name', 'assigned_date', 'returned_date',
            'status', 'created_at', 'updated_at'
        ]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if self.instance.status != 'allocated':
            raise serializers.ValidationError({
                'status': 'Only active allocations can be updated.'
            })
        expected_return_date = attrs.get(
            'expected_return_date', self.instance.expected_return_date
        )
        if expected_return_date and expected_return_date < self.instance.assigned_date:
            raise serializers.ValidationError({
                'expected_return_date': 'Expected return date cannot be earlier than assigned date.'
            })
        if 'notes' in attrs:
            attrs['notes'] = attrs['notes'].strip()
        return attrs


class AssetAllocationReturnSerializer(serializers.Serializer):
    returned_date = serializers.DateField()
    notes = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)

    def validate(self, attrs):
        allocation = self.instance
        if allocation.status != 'allocated':
            raise serializers.ValidationError({
                'status': 'This allocation has already been returned.'
            })
        if attrs['returned_date'] < allocation.assigned_date:
            raise serializers.ValidationError({
                'returned_date': 'Returned date cannot be earlier than assigned date.'
            })
        return attrs

    def update(self, instance, validated_data):
        with transaction.atomic():
            allocation = AssetAllocation.objects.select_for_update().get(pk=instance.pk)
            asset = Asset.objects.select_for_update().get(pk=allocation.asset_id)
            if allocation.status != 'allocated':
                raise serializers.ValidationError({
                    'status': 'This allocation has already been returned.'
                })

            returned_date = validated_data['returned_date']
            if returned_date < allocation.assigned_date:
                raise serializers.ValidationError({
                    'returned_date': 'Returned date cannot be earlier than assigned date.'
                })

            allocation.status = 'returned'
            allocation.returned_date = returned_date
            return_notes = validated_data.get('notes', '').strip()
            if return_notes:
                existing_notes = allocation.notes.strip()
                allocation.notes = '\n'.join(
                    part for part in (existing_notes, f'Return notes: {return_notes}') if part
                )
            allocation.save(update_fields=['status', 'returned_date', 'notes', 'updated_at'])

            asset.status = 'available'
            asset.save(update_fields=['status', 'updated_at'])
            return allocation

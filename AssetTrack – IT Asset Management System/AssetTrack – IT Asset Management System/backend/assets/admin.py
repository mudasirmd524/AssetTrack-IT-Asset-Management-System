from django.contrib import admin

from .models import (
    Asset,
    AssetAllocation,
    AssetCategory,
    AssetMaintenance,
)

@admin.register(AssetCategory)
class AssetCategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'code', 'is_active', 'updated_at')
    search_fields = ('name', 'code')
    list_filter = ('is_active',)
    readonly_fields = ('created_at', 'updated_at')

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Asset)
class AssetAdmin(admin.ModelAdmin):
    list_display = (
        'asset_tag', 'name', 'category', 'brand', 'model', 'status', 'is_active'
    )
    search_fields = ('asset_tag', 'name', 'serial_number', 'brand', 'model')
    list_filter = ('category', 'status', 'is_active')
    readonly_fields = ('asset_tag', 'created_at', 'updated_at')

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AssetAllocation)
class AssetAllocationAdmin(admin.ModelAdmin):
    list_display = (
        'asset', 'employee', 'assigned_date', 'expected_return_date',
        'returned_date', 'status'
    )
    search_fields = (
        'asset__asset_tag', 'asset__name', 'employee__employee_id',
        'employee__first_name', 'employee__last_name'
    )
    list_filter = ('status', 'assigned_date', 'expected_return_date', 'returned_date')
    readonly_fields = (
        'asset', 'employee', 'assigned_date', 'expected_return_date',
        'returned_date', 'status', 'notes', 'created_at', 'updated_at'
    )
    raw_id_fields = ('asset', 'employee')

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False



@admin.register(AssetMaintenance)
class AssetMaintenanceAdmin(admin.ModelAdmin):
    list_display = (
        'asset',
        'issue_title',
        'reported_date',
        'status',
        'vendor',
        'cost',
        'completed_date',
    )

    search_fields = (
        'asset__asset_tag',
        'asset__name',
        'issue_title',
        'vendor',
    )

    list_filter = (
        'status',
        'reported_date',
        'completed_date',
    )

    readonly_fields = ('created_at', 'updated_at')

    def has_delete_permission(self, request, obj=None):
        return False
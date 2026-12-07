from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Asset, AssetAllocation, AssetCategory
from .serializers import (
    AssetAllocationReturnSerializer,
    AssetAllocationSerializer,
    AssetAllocationUpdateSerializer,
    AssetCategorySerializer,
    AssetSerializer,
)


class ActiveStatusFilterMixin:
    def filter_active_status(self, queryset):
        if self.action != 'list':
            return queryset

        status_filter = self.request.query_params.get('status', 'active')
        if status_filter == 'active':
            return queryset.filter(is_active=True)
        if status_filter == 'inactive':
            return queryset.filter(is_active=False)
        if status_filter == 'all':
            return queryset
        return None


class AssetCategoryViewSet(ActiveStatusFilterMixin, viewsets.ModelViewSet):
    queryset = AssetCategory.objects.all()
    serializer_class = AssetCategorySerializer
    permission_classes = [IsAuthenticated]
    search_fields = ['name', 'code']
    filterset_fields = ['is_active']
    ordering_fields = ['name', 'code', 'created_at']

    def get_queryset(self):
        queryset = super().get_queryset()
        filtered = self.filter_active_status(queryset)
        return queryset.none() if filtered is None else filtered

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        category.is_active = False
        category.save(update_fields=['is_active'])
        return Response(
            {'message': 'Asset category deactivated successfully.'},
            status=status.HTTP_200_OK
        )


class AssetViewSet(ActiveStatusFilterMixin, viewsets.ModelViewSet):
    queryset = Asset.objects.select_related('category').all()
    serializer_class = AssetSerializer
    permission_classes = [IsAuthenticated]
    search_fields = [
        'asset_tag',
        'name',
        'serial_number',
        'brand',
        'model',
        'category__name',
    ]
    filterset_fields = ['category', 'is_active']
    ordering_fields = ['asset_tag', 'name', 'purchase_date', 'created_at']

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action != 'list':
            return queryset

        status_filter = self.request.query_params.get('status', 'active')
        if status_filter == 'active':
            return queryset.filter(is_active=True)
        if status_filter == 'inactive':
            return queryset.filter(is_active=False)
        if status_filter == 'all':
            return queryset

        # The same query parameter also supports the Asset model's existing
        # lifecycle choices (available, under_maintenance, retired, lost).
        valid_asset_statuses = {choice[0] for choice in Asset.STATUS_CHOICES}
        if status_filter in valid_asset_statuses:
            return queryset.filter(status=status_filter)
        return queryset.none()

    def destroy(self, request, *args, **kwargs):
        asset = self.get_object()
        asset.is_active = False
        asset.save(update_fields=['is_active'])
        return Response(
            {'message': 'Asset deactivated successfully.'},
            status=status.HTTP_200_OK
        )


class AssetAllocationViewSet(viewsets.ModelViewSet):
    queryset = AssetAllocation.objects.select_related(
        'asset', 'employee'
    ).all()
    serializer_class = AssetAllocationSerializer
    permission_classes = [IsAuthenticated]
    search_fields = [
        'asset__asset_tag',
        'asset__name',
        'employee__employee_id',
        'employee__first_name',
        'employee__last_name',
    ]
    filterset_fields = ['asset', 'employee', 'status']
    ordering_fields = ['assigned_date', 'expected_return_date', 'returned_date', 'created_at']
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def get_serializer_class(self):
        if self.action == 'partial_update':
            return AssetAllocationUpdateSerializer
        if self.action == 'return_asset':
            return AssetAllocationReturnSerializer
        return AssetAllocationSerializer

    @action(detail=True, methods=['post'], url_path='return')
    def return_asset(self, request, *args, **kwargs):
        allocation = self.get_object()
        serializer = self.get_serializer(allocation, data=request.data)
        serializer.is_valid(raise_exception=True)
        allocation = serializer.save()
        return Response(
            AssetAllocationSerializer(allocation, context=self.get_serializer_context()).data,
            status=status.HTTP_200_OK
        )

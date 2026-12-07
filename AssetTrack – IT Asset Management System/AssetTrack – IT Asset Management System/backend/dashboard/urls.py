from django.urls import path

from .views import (
    DashboardAssetDistributionView,
    DashboardOrganizationView,
    DashboardOverviewView,
    DashboardRecentAssetsView,
)

urlpatterns = [
    path('overview/', DashboardOverviewView.as_view(), name='overview'),
    path('organization/', DashboardOrganizationView.as_view(), name='organization'),
    path('asset-distribution/', DashboardAssetDistributionView.as_view(), name='asset-distribution'),
    path('recent-assets/', DashboardRecentAssetsView.as_view(), name='recent-assets'),
]
